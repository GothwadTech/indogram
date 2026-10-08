import { memo, useState } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { ApiStarsAmount, ApiTonAmount, ApiUser } from '../../../api/types';
import type { IconName } from '../../../types/icons';
import { SettingsScreens } from '../../../types';

import { FAQ_URL, PRIVACY_URL, TON_CURRENCY_CODE } from '../../../config';
import { getMainUsername, getUserFullName } from '../../../global/helpers';
import { formatStarsAmount } from '../../../global/helpers/payments';
import {
  selectIsGiveawayGiftsPurchaseAvailable,
  selectIsPremiumPurchaseBlocked,
  selectUser,
  selectUserFullInfo,
} from '../../../global/selectors';
import buildClassName from '../../../util/buildClassName';
import { convertCurrencyFromBaseUnit } from '../../../util/formatCurrency';
import { formatStarsAsIcon, formatTonAsIcon } from '../../../util/localization/format';
import renderText from '../../common/helpers/renderText';

import useFlag from '../../../hooks/useFlag';
import useHistoryBack from '../../../hooks/useHistoryBack';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Avatar from '../../common/Avatar';
import Icon from '../../common/icons/Icon';
import ConfirmDialog from '../../ui/ConfirmDialog';
import SearchInput from '../../ui/SearchInput';

import styles from './SettingsMain.module.scss';

type OwnProps = {
  isActive?: boolean;
  onReset: () => void;
};

type StateProps = {
  sessionCount: number;
  currentUser?: ApiUser;
  bio?: string;
  canBuyPremium?: boolean;
  isGiveawayAvailable?: boolean;
  starsBalance?: ApiStarsAmount;
  tonBalance?: ApiTonAmount;
};

type SettingsItem = {
  icon: IconName;
  title: string;
  subtitle?: string;
  value?: React.ReactNode;
  isHidden?: boolean;
  onClick: () => void;
};

const PROFILE_AVATAR_SIZE = 48;

const SettingsMain = ({
  isActive,
  currentUser,
  bio,
  sessionCount,
  canBuyPremium,
  isGiveawayAvailable,
  starsBalance,
  tonBalance,
  onReset,
}: OwnProps & StateProps) => {
  const {
    openPremiumModal,
    openSupportChat,
    openUrl,
    openGiftRecipientPicker,
    openStarsBalanceModal,
    openSettingsScreen,
  } = getActions();
  const lang = useLang();

  const [searchQuery, setSearchQuery] = useState('');
  const [isSupportDialogOpen, openSupportDialog, closeSupportDialog] = useFlag();

  useHistoryBack({
    isActive,
    onBack: onReset,
  });

  const handleOpenSupport = useLastCallback(() => {
    openSupportChat();
    closeSupportDialog();
  });

  const handleEditProfile = useLastCallback(() => {
    openSettingsScreen({ screen: SettingsScreens.EditProfile });
  });

  const handleResetSearch = useLastCallback(() => {
    setSearchQuery('');
  });

  const settingsItems: SettingsItem[] = [
    {
      icon: 'user',
      title: lang('SettingsAccount'),
      subtitle: lang('SettingsAccountDesc'),
      onClick: handleEditProfile,
    },
    {
      icon: 'lock',
      title: lang('PrivacySettings'),
      subtitle: lang('SettingsPrivacyDesc'),
      onClick: () => openSettingsScreen({ screen: SettingsScreens.Privacy }),
    },
    {
      icon: 'unmute',
      title: lang('Notifications'),
      subtitle: lang('SettingsNotificationsDesc'),
      onClick: () => openSettingsScreen({ screen: SettingsScreens.Notifications }),
    },
    {
      icon: 'settings',
      title: lang('TelegramGeneralSettingsViewController'),
      subtitle: lang('SettingsGeneralDesc'),
      onClick: () => openSettingsScreen({ screen: SettingsScreens.General }),
    },
    {
      icon: 'data',
      title: lang('DataSettings'),
      subtitle: lang('SettingsDataDesc'),
      onClick: () => openSettingsScreen({ screen: SettingsScreens.DataStorage }),
    },
    {
      icon: 'folder',
      title: lang('Filters'),
      subtitle: lang('SettingsFoldersDesc'),
      onClick: () => openSettingsScreen({ screen: SettingsScreens.Folders }),
    },
    {
      icon: 'animations',
      title: lang('MenuAnimations'),
      subtitle: lang('SettingsPerformanceDesc'),
      onClick: () => openSettingsScreen({ screen: SettingsScreens.Performance }),
    },
    {
      icon: 'smile',
      title: lang('MenuStickers'),
      subtitle: lang('SettingsStickersDesc'),
      onClick: () => openSettingsScreen({ screen: SettingsScreens.Stickers }),
    },
    {
      icon: 'language',
      title: lang('Language'),
      subtitle: lang('SettingsLanguageDesc', { language: lang.languageInfo?.nativeName || lang.rawCode }),
      onClick: () => openSettingsScreen({ screen: SettingsScreens.Language }),
    },
    {
      icon: 'devices-filled',
      title: lang('SessionsTitle'),
      subtitle: lang('SettingsSessionsDesc'),
      value: sessionCount > 0 ? lang.number(sessionCount) : undefined,
      onClick: () => openSettingsScreen({ screen: SettingsScreens.ActiveSessions }),
    },
    {
      icon: 'star',
      title: lang('TelegramPremium'),
      isHidden: !canBuyPremium,
      onClick: () => openPremiumModal(),
    },
    {
      icon: 'stars-filled',
      title: lang('MenuStars'),
      value: starsBalance && formatStarsAsIcon(lang, formatStarsAmount(lang, starsBalance), {
        asFont: true,
        withIconLast: true,
        className: styles.balanceStar,
      }),
      onClick: () => openStarsBalanceModal({}),
    },
    {
      icon: 'gram-filled',
      title: lang('MenuGram'),
      value: tonBalance && formatTonAsIcon(lang, convertCurrencyFromBaseUnit(tonBalance.amount, tonBalance.currency), {
        withIconLast: true,
        className: styles.balanceGem,
      }),
      onClick: () => openStarsBalanceModal({ currency: TON_CURRENCY_CODE }),
    },
    {
      icon: 'gift',
      title: lang('MenuSendGift'),
      isHidden: !isGiveawayAvailable,
      onClick: () => openGiftRecipientPicker(),
    },
    {
      icon: 'support-filled',
      title: lang('AskAQuestion'),
      onClick: openSupportDialog,
    },
    {
      icon: 'help',
      title: lang('MenuTelegramFaq'),
      onClick: () => openUrl({ url: FAQ_URL }),
    },
    {
      icon: 'privacy-policy',
      title: lang('MenuPrivacyPolicy'),
      onClick: () => openUrl({ url: PRIVACY_URL }),
    },
  ];
  const query = searchQuery.trim().toLowerCase();
  const filteredItems = settingsItems.filter(({ title, subtitle, isHidden }) => (
    !isHidden && (!query || `${title} ${subtitle || ''}`.toLowerCase().includes(query))
  ));
  const username = currentUser && getMainUsername(currentUser);

  return (
    <div
      className={buildClassName(styles.root, 'settings-main-scroll', 'custom-scroll')}
      dir={lang.isRtl ? 'rtl' : undefined}
    >
      <div className={styles.searchSection}>
        <label className="visually-hidden" htmlFor="profile-settings-search">{lang('SearchSettings')}</label>
        <SearchInput
          inputId="profile-settings-search"
          className={styles.searchInput}
          placeholder={lang('SearchSettings')}
          value={searchQuery}
          onChange={setSearchQuery}
          onReset={handleResetSearch}
        />
      </div>

      {!query && currentUser && (
        <div className={styles.selfProfile}>
          <button
            type="button"
            className={styles.row}
            onClick={handleEditProfile}
            aria-label={lang('SettingsInformation')}
          >
            <Avatar className={styles.avatar} peer={currentUser} size={PROFILE_AVATAR_SIZE} />
            <span className={styles.details}>
              <span className={styles.title} dir="auto">{renderText(getUserFullName(currentUser) || '')}</span>
              <span className={styles.subtitle} dir="auto">
                {username ? `@${username}` : lang('SettingsInformation')}
              </span>
            </span>
            <Icon name="next" className={styles.chevron} />
          </button>
          {bio && (
            <button type="button" className={styles.row} onClick={handleEditProfile}>
              <span className={styles.iconContainer}><Icon name="info" className={styles.settingIcon} /></span>
              <span className={styles.details}>
                <span className={styles.bioLabel}>{lang('UserBio')}</span>
                <span className={styles.bio} dir="auto">{renderText(bio)}</span>
              </span>
              <Icon name="next" className={styles.chevron} />
            </button>
          )}
        </div>
      )}

      <div className={styles.menuSection}>
        {filteredItems.map(({ icon, title, subtitle, value, onClick }) => (
          <button key={title} type="button" className={styles.row} onClick={onClick}>
            <span className={styles.iconContainer}><Icon name={icon} className={styles.settingIcon} /></span>
            <span className={styles.details}>
              <span className={styles.title}>{title}</span>
              {subtitle && <span className={styles.subtitle}>{subtitle}</span>}
            </span>
            {value !== undefined && <span className={styles.value}>{value}</span>}
            <Icon name="next" className={styles.chevron} />
          </button>
        ))}
        {!filteredItems.length && (
          <div className={styles.emptyState} role="status">
            <Icon name="search" className={styles.emptyIcon} />
            <p className={styles.emptyTitle}>{lang('ChatListSearchNoResults')}</p>
            <p className={styles.emptyDescription}>{lang('ChatListSearchNoResultsDescription')}</p>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={isSupportDialogOpen}
        confirmLabel={lang('OK')}
        title={lang('AskAQuestion')}
        textParts={lang('MenuAskText', undefined, { withNodes: true, renderTextFilters: ['br'] })}
        confirmHandler={handleOpenSupport}
        onClose={closeSupportDialog}
      />
    </div>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => {
    const { currentUserId } = global;

    return {
      sessionCount: global.activeSessions.orderedHashes.length,
      currentUser: currentUserId ? selectUser(global, currentUserId) : undefined,
      bio: currentUserId ? selectUserFullInfo(global, currentUserId)?.bio : undefined,
      canBuyPremium: !selectIsPremiumPurchaseBlocked(global),
      isGiveawayAvailable: selectIsGiveawayGiftsPurchaseAvailable(global),
      starsBalance: global.stars?.balance,
      tonBalance: global.ton?.balance,
    };
  },
)(SettingsMain));
