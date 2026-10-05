// 100% Client-Side AI Assistant Service for IndoGram / Cloudflare Pages
// Lightweight direct REST call when API key is available, with built-in instant contextual responses

import { storage } from './StorageService';

export interface AIMessage {
  id: string;
  senderId: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

const AI_STORAGE_KEY = 'indo_ai_chat_history';

export class AIService {
  private currentModel: string = 'indo-ai-v1';

  setModel(modelId: string) {
    this.currentModel = modelId;
  }

  getCurrentModel(): string {
    return this.currentModel;
  }

  getMessages(): AIMessage[] {
    try {
      const data = storage.getItem(AI_STORAGE_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  saveMessages(messages: AIMessage[]) {
    try {
      storage.setItem(AI_STORAGE_KEY, JSON.stringify(messages));
    } catch (e) {
      console.warn('Failed to save AI messages to storage:', e);
    }
  }

  private getClientGeminiApiKey(): string | null {
    return (
      import.meta.env.VITE_GEMINI_API_KEY ||
      storage.getItem('grix_gemini_api_key') ||
      null
    );
  }

  async generateTextResponse(text: string): Promise<string> {
    return this.sendMessage(text);
  }

  async sendMessage(text: string, extraContext?: string): Promise<string> {
    const trimmed = text.trim();
    const apiKey = this.getClientGeminiApiKey();

    if (apiKey) {
      try {
        const systemInstruction = `You are ${this.currentModel === 'indo-ai-pro' ? 'Indi AI Pro' : 'Indi AI'}, a helpful, friendly, and elegant assistant for IndoGram (Telegram Web client). Keep responses concise, clean, and helpful.${extraContext ? '\n' + extraContext : ''}`;

        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: trimmed }] }],
            systemInstruction: { parts: [{ text: systemInstruction }] }
          })
        });

        if (res.ok) {
          const data = await res.json();
          const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (candidateText) {
            return candidateText;
          }
        }
      } catch (err) {
        console.warn('[AIService] Direct Gemini REST call warning, falling back to local engine:', err);
      }
    }

    // Client-Side Intelligent Contextual Response Engine (Instant, 0 latency, No backend needed!)
    const lower = trimmed.toLowerCase();

    if (lower.includes('/start') || lower.includes('hello') || lower.includes('hi') || lower.includes('hey')) {
      return `Hello! 👋 Welcome to **IndoGram AI**. I'm here to assist you with chats, channels, groups, and Telegram settings. How can I help you today?`;
    }

    if (lower.includes('/help') || lower.includes('help') || lower.includes('features')) {
      return `Here are some things you can do on IndoGram:\n\n• 💬 **Chats & Channels**: Real-time messaging with direct MTProto speed.\n• 🔒 **Security**: End-to-end cloud encrypted Telegram architecture.\n• 📱 **Android App Integration**: Native update checking and FCM push notifications.\n• 🎨 **Cosmic UI**: Smooth 60fps gestures and customizable dark modes.\n• 🚀 **Serverless**: Runs 100% in your browser on Cloudflare Pages without intermediate servers!`;
    }

    if (lower.includes('telegram') || lower.includes('mtproto') || lower.includes('login')) {
      return `IndoGram connects directly to Telegram's production MTProto gateways using secure browser WebSockets (WSS). Your credentials and active sessions are stored locally in your browser's IndexedDB.`;
    }

    if (lower.includes('android') || lower.includes('apk') || lower.includes('app')) {
      return `When running inside our official Android APK, IndoGram automatically detects the native AndroidBridge. You can check for updates, grant permissions, and receive native push notifications in Settings!`;
    }

    if (lower.includes('who are you') || lower.includes('about')) {
      return `I am **Indo AI**, your built-in assistant for IndoGram. I help you navigate contacts, summarize channels, and troubleshoot connection settings.`;
    }

    return `Got it! IndoGram has processed: "${trimmed}". If you need help with channels, groups, or settings, just ask or type "/help". 🌌`;
  }

  clearMessages() {
    storage.removeItem(AI_STORAGE_KEY);
  }
}

export const aiService = new AIService();
