import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

app.use(express.json());

// In-memory store for pending MTProto sign-in clients
interface PendingAuth {
  client: TelegramClient;
  phone: string;
  phoneCodeHash: string;
  apiId: number;
  apiHash: string;
  createdAt: number;
}

const pendingSessions = new Map<string, PendingAuth>();
// Cache for authenticated active clients to avoid reconnect overhead
const activeClients = new Map<string, TelegramClient>();

// Garbage collect sessions older than 15 minutes
setInterval(() => {
  const now = Date.now();
  for (const [token, data] of pendingSessions.entries()) {
    if (now - data.createdAt > 15 * 60 * 1000) {
      try {
        data.client.disconnect();
      } catch (_) {}
      pendingSessions.delete(token);
    }
  }
}, 60 * 1000);

// Default Telegram API Credentials (fallbacks if not set in env)
const DEFAULT_API_ID = parseInt(process.env.TELEGRAM_API_ID || '2040', 10);
const DEFAULT_API_HASH = process.env.TELEGRAM_API_HASH || 'b18441a1ff607e10a989891a5462e627';

// Helper to get or create an active TelegramClient
async function getConnectedClient(sessionString: string, apiId: number = DEFAULT_API_ID, apiHash: string = DEFAULT_API_HASH): Promise<TelegramClient> {
  const cacheKey = `${apiId}:${sessionString}`;
  if (activeClients.has(cacheKey)) {
    const existing = activeClients.get(cacheKey)!;
    if (existing.connected) return existing;
  }

  const client = new TelegramClient(new StringSession(sessionString), apiId, apiHash, {
    connectionRetries: 5,
    deviceModel: 'IndoGram Web',
    systemVersion: '1.0.0',
    appVersion: 'IndoGram 1.0.0',
    useWSS: false, // Node native TCP/WSS works reliably
  });

  await client.connect();
  activeClients.set(cacheKey, client);
  return client;
}

// ==========================================
// OPTION A: MTPROTO NATIVE AUTH ENDPOINTS
// ==========================================

// 1. Send OTP Code to phone via Telegram MTProto
app.post('/api/telegram/send-code', async (req, res) => {
  try {
    const { phone, apiId, apiHash } = req.body;
    if (!phone) {
      return res.status(400).json({ success: false, error: 'PHONE_NUMBER_REQUIRED', message: 'Phone number is required.' });
    }

    const cleanPhone = phone.replace(/[^\d+]/g, '');
    const activeApiId = apiId ? parseInt(apiId, 10) : DEFAULT_API_ID;
    const activeApiHash = apiHash ? apiHash.trim() : DEFAULT_API_HASH;

    console.log(`[MTProto Server] Initiating Telegram sendCode for: ${cleanPhone}...`);

    const client = new TelegramClient(new StringSession(''), activeApiId, activeApiHash, {
      connectionRetries: 5,
      deviceModel: 'IndoGram Web',
      systemVersion: '1.0.0',
      appVersion: 'IndoGram 1.0.0',
    });

    await client.connect();

    const { phoneCodeHash, isCodeViaApp } = await client.sendCode(
      { apiId: activeApiId, apiHash: activeApiHash },
      cleanPhone
    );

    const sessionToken = crypto.randomBytes(24).toString('hex');
    pendingSessions.set(sessionToken, {
      client,
      phone: cleanPhone,
      phoneCodeHash,
      apiId: activeApiId,
      apiHash: activeApiHash,
      createdAt: Date.now(),
    });

    console.log(`[MTProto Server] Code dispatched successfully to: ${cleanPhone} (viaApp: ${isCodeViaApp})`);

    return res.json({
      success: true,
      phoneCodeHash,
      sessionToken,
      isCodeViaApp: !!isCodeViaApp,
      message: isCodeViaApp
        ? 'Code sent to your existing Telegram app. Check your other logged-in device.'
        : 'SMS OTP sent to your phone number.',
    });
  } catch (err: any) {
    console.error('[MTProto Server Error] sendCode:', err);
    const code = err.errorMessage || err.code || 'SEND_CODE_FAILED';
    let message = err.errorMessage || err.message || 'Failed to dispatch Telegram code.';
    if (code === 'PHONE_NUMBER_INVALID') message = 'The phone number you entered is invalid. Please check the country code and digits.';
    if (code.includes('FLOOD_WAIT')) message = 'Too many attempts. Telegram has temporarily rate-limited your number. Please wait a few moments.';
    if (code === 'PHONE_PASSWORD_FLOOD') message = 'Rate limit on verification attempts. Please wait before trying again.';

    return res.status(400).json({ success: false, error: code, message });
  }
});

// 2. Verify OTP & Sign In
app.post('/api/telegram/verify-code', async (req, res) => {
  try {
    const { phone, code, phoneCodeHash, sessionToken, password } = req.body;
    if (!code) {
      return res.status(400).json({ success: false, error: 'CODE_REQUIRED', message: 'Verification code is required.' });
    }

    let authData: PendingAuth | undefined;
    if (sessionToken && pendingSessions.has(sessionToken)) {
      authData = pendingSessions.get(sessionToken);
    }

    const activeApiId = authData?.apiId || DEFAULT_API_ID;
    const activeApiHash = authData?.apiHash || DEFAULT_API_HASH;
    const client = authData?.client || new TelegramClient(new StringSession(''), activeApiId, activeApiHash, {
      connectionRetries: 5,
    });

    if (!client.connected) {
      await client.connect();
    }

    const activePhone = (phone || authData?.phone || '').replace(/[^\d+]/g, '');
    const activeHash = phoneCodeHash || authData?.phoneCodeHash || '';

    // If 2FA password was provided directly
    if (password) {
      console.log(`[MTProto Server] Signing in with 2FA password for ${activePhone}...`);
      await client.signInWithPassword(
        { apiId: activeApiId, apiHash: activeApiHash },
        {
          password: async () => password,
          onError: (err) => {
            throw err;
          },
        }
      );
    } else {
      console.log(`[MTProto Server] Signing in with OTP code for ${activePhone}...`);
      try {
        await client.invoke(
          new Api.auth.SignIn({
            phoneNumber: activePhone,
            phoneCodeHash: activeHash,
            phoneCode: code.trim(),
          })
        );
      } catch (invokeErr: any) {
        if (invokeErr.errorMessage === 'SESSION_PASSWORD_NEEDED') {
          return res.json({
            success: false,
            requiresPassword: true,
            sessionToken,
            phone: activePhone,
            message: 'Two-Step Verification (Cloud Password) is enabled on this Telegram account. Please enter your password.',
          });
        }
        throw invokeErr;
      }
    }

    const sessionString = (client.session.save() as unknown) as string;
    let me: any = null;
    try {
      me = await client.getMe();
    } catch (_) {}

    if (sessionToken) {
      pendingSessions.delete(sessionToken);
    }

    console.log(`[MTProto Server] User authenticated successfully:`, me?.username || me?.firstName || me?.id);

    return res.json({
      success: true,
      sessionString,
      user: {
        id: me?.id?.toString() || 'user_' + Date.now(),
        firstName: me?.firstName || 'Telegram User',
        lastName: me?.lastName || '',
        username: me?.username || '',
        phone: me?.phone || activePhone,
        avatar: me?.photo ? `https://t.me/i/userpic/320/${me.username || me.id}.jpg` : '',
      },
    });
  } catch (err: any) {
    console.error('[MTProto Server Error] verifyCode:', err);
    const code = err.errorMessage || err.code || 'VERIFICATION_FAILED';
    let message = err.errorMessage || err.message || 'Verification failed. Please check the code.';
    if (code === 'PHONE_CODE_INVALID') message = 'The code you entered is invalid. Please double check the Telegram app or SMS.';
    if (code === 'PHONE_CODE_EXPIRED') message = 'The verification code has expired. Please request a new code.';
    if (code === 'PASSWORD_HASH_INVALID') message = 'The 2FA Cloud Password you entered is incorrect.';

    return res.status(400).json({ success: false, error: code, message });
  }
});

// 3. Verify Session String / Auto-Login Check
app.post('/api/telegram/check-session', async (req, res) => {
  try {
    const { sessionString } = req.body;
    if (!sessionString) {
      return res.status(400).json({ success: false, error: 'NO_SESSION' });
    }

    const client = await getConnectedClient(sessionString);
    const me: any = await client.getMe();

    if (!me) {
      return res.status(401).json({ success: false, error: 'SESSION_EXPIRED' });
    }

    return res.json({
      success: true,
      user: {
        id: me.id?.toString(),
        firstName: me.firstName || 'Telegram User',
        lastName: me.lastName || '',
        username: me.username || '',
        phone: me.phone || '',
        avatar: me.photo ? `https://t.me/i/userpic/320/${me.username || me.id}.jpg` : '',
      },
    });
  } catch (err: any) {
    return res.status(401).json({ success: false, error: err.errorMessage || 'INVALID_SESSION' });
  }
});

// 4. Fetch User Dialogs / Active Chats
app.post('/api/telegram/dialogs', async (req, res) => {
  try {
    const { sessionString, limit } = req.body;
    if (!sessionString) {
      return res.status(400).json({ success: false, error: 'NO_SESSION' });
    }

    const client = await getConnectedClient(sessionString);
    const dialogs = await client.getDialogs({ limit: limit || 30 });

    const formatted = dialogs.map((d: any) => ({
      id: d.id?.toString(),
      name: d.title || d.name || 'Telegram Contact',
      isGroup: d.isGroup || false,
      isChannel: d.isChannel || false,
      unreadCount: d.unreadCount || 0,
      lastMessage: d.message?.message || (d.message?.media ? '[Media]' : ''),
      lastMessageTime: d.message?.date ? d.message.date * 1000 : Date.now(),
      pinned: !!d.pinned,
    }));

    return res.json({ success: true, dialogs: formatted });
  } catch (err: any) {
    console.warn('[MTProto Server] Fetch dialogs error:', err);
    return res.status(500).json({ success: false, error: err.message, dialogs: [] });
  }
});

// 5. Send Message
app.post('/api/telegram/send-message', async (req, res) => {
  try {
    const { sessionString, peerId, message } = req.body;
    if (!sessionString || !peerId || !message) {
      return res.status(400).json({ success: false, error: 'MISSING_PARAMS' });
    }

    const client = await getConnectedClient(sessionString);
    const sent = await client.sendMessage(peerId, { message });

    return res.json({
      success: true,
      messageId: sent.id,
      date: sent.date * 1000,
    });
  } catch (err: any) {
    console.warn('[MTProto Server] Send message error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// OPTION B: OFFICIAL TELEGRAM LOGIN WIDGET
// ==========================================

// Official Telegram Web Login Widget verification
app.post('/api/telegram/widget-verify', (req, res) => {
  try {
    const authData = req.body;
    if (!authData || !authData.id || !authData.hash) {
      return res.status(400).json({ success: false, error: 'INVALID_WIDGET_DATA', message: 'Incomplete Telegram auth data.' });
    }

    // Official Telegram Auth Data verification
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (botToken) {
      const checkHash = authData.hash;
      const dataCheckArr: string[] = [];
      for (const key of Object.keys(authData).sort()) {
        if (key !== 'hash') {
          dataCheckArr.push(`${key}=${authData[key]}`);
        }
      }
      const dataCheckString = dataCheckArr.join('\n');
      const secretKey = crypto.createHash('sha256').update(botToken).digest();
      const calculatedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

      if (calculatedHash !== checkHash) {
        return res.status(401).json({ success: false, error: 'HASH_MISMATCH', message: 'Telegram authentication signature mismatch.' });
      }
    }

    // Check expiration (24 hours)
    const now = Math.floor(Date.now() / 1000);
    if (authData.auth_date && now - parseInt(authData.auth_date, 10) > 86400) {
      return res.status(401).json({ success: false, error: 'AUTH_EXPIRED', message: 'Telegram authentication has expired.' });
    }

    const syntheticSession = `widget_${authData.id}_${crypto.randomBytes(16).toString('hex')}`;

    return res.json({
      success: true,
      sessionString: syntheticSession,
      user: {
        id: String(authData.id),
        firstName: authData.first_name || 'Telegram User',
        lastName: authData.last_name || '',
        username: authData.username || '',
        phone: authData.phone || '',
        avatar: authData.photo_url || '',
      },
    });
  } catch (err: any) {
    console.error('[Widget Server Error]:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// VITE DEV MIDDLEWARE & PRODUCTION SERVING
// ==========================================

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[IndoGram Server] Running on http://0.0.0.0:${PORT} (Full-Stack MTProto Gateway ready)`);
  });
}

startServer().catch((err) => {
  console.error('[Server Startup Error]:', err);
  process.exit(1);
});
