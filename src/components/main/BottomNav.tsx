import { memo } from '../../lib/teact/teact';

import buildClassName from '../../util/buildClassName';

import useAppLayout from '../../hooks/useAppLayout';
import useLang from '../../hooks/useLang';
import useMainTabs, { MAIN_TABS, useMainTabBadges } from '../../hooks/useMainTabs';

import Icon from '../common/icons/Icon';

import './BottomNav.scss';

// Tab bar pinned below the left column, which is the whole screen on phones
const BottomNav = () => {
  const { isDesktop } = useAppLayout();
  const lang = useLang();
  const { activeTab, handleTabSelect } = useMainTabs();
  const badges = useMainTabBadges();

  // Shown on every layout that has no desktop sidebar, i.e. below the rail breakpoint
  if (isDesktop) {
    return undefined;
  }

  return (
    <nav className="BottomNav">
      {MAIN_TABS.map(({ tab, icon, activeIcon, titleKey }) => {
        const isActive = tab === activeTab;
        const badgeCount = badges[tab as keyof typeof badges];

        return (
          <button
            key={tab}
            type="button"
            className={buildClassName('BottomNav-tab', isActive && 'active')}
            onClick={() => handleTabSelect(tab)}
          >
            <span className="BottomNav-icon-wrapper">
              <Icon name={isActive ? activeIcon : icon} className="BottomNav-icon" />
              {Boolean(badgeCount) && <span className="BottomNav-badge">{badgeCount}</span>}
            </span>
            <span className="BottomNav-title">{lang(titleKey)}</span>
          </button>
        );
      })}
    </nav>
  );
};

export default memo(BottomNav);
