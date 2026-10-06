import { memo } from '../../lib/teact/teact';

import buildClassName from '../../util/buildClassName';

import useAppLayout from '../../hooks/useAppLayout';
import useLang from '../../hooks/useLang';
import useMainTabs, { MAIN_TABS, type MainTab, useMainTabBadges } from '../../hooks/useMainTabs';

import Icon from '../common/icons/Icon';

import './NavRail.scss';

const BOTTOM_TABS: MainTab[] = ['settings'];
const TOP_TABS = MAIN_TABS.filter(({ tab }) => !BOTTOM_TABS.includes(tab));
const FOOTER_TABS = MAIN_TABS.filter(({ tab }) => BOTTOM_TABS.includes(tab));

// Desktop sidebar, similar to the one in WhatsApp Web: icons switch the left column content
const NavRail = () => {
  const { isDesktop } = useAppLayout();
  const lang = useLang();
  const { activeTab, handleTabSelect } = useMainTabs();
  const badges = useMainTabBadges();

  if (!isDesktop) {
    return undefined;
  }

  function renderTab({ tab, icon, activeIcon, titleKey }: typeof MAIN_TABS[number]) {
    const isActive = tab === activeTab;
    const badgeCount = badges[tab as keyof typeof badges];

    return (
      <button
        key={tab}
        type="button"
        className={buildClassName('NavRail-item', isActive && 'active')}
        onClick={() => handleTabSelect(tab)}
        title={lang(titleKey)}
      >
        <span className="NavRail-icon-wrapper">
          <Icon name={isActive ? activeIcon : icon} className="NavRail-icon" />
          {Boolean(badgeCount) && <span className="NavRail-badge">{badgeCount}</span>}
        </span>
        <span className="NavRail-title">{lang(titleKey)}</span>
      </button>
    );
  }

  return (
    <nav className="NavRail">
      <div className="NavRail-group">
        {TOP_TABS.map(renderTab)}
      </div>
      <div className="NavRail-group">
        {FOOTER_TABS.map(renderTab)}
      </div>
    </nav>
  );
};

export default memo(NavRail);
