import { memo, useState } from '../../../lib/teact/teact';

import { requestMeasure } from '../../../lib/fasterdom/fasterdom';
import buildClassName from '../../../util/buildClassName';

import useHistoryBack from '../../../hooks/useHistoryBack';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import SearchInput from '../../ui/SearchInput';
import CallHistory from './CallHistory';
import ContactList from './ContactList';

import styles from './Calls.module.scss';

export type OwnProps = {
  filter: string;
  isActive: boolean;
  onFilterChange: (query: string) => void;
  onReset: () => void;
};

type CallsTab = 'recents' | 'contacts';

const Calls = ({ filter, isActive, onFilterChange, onReset }: OwnProps) => {
  const lang = useLang();
  const [activeTab, setActiveTab] = useState<CallsTab>('contacts');

  useHistoryBack({ isActive, onBack: onReset });

  const handleSwitchTab = useLastCallback((tab: CallsTab) => {
    setActiveTab(tab);
    onFilterChange('');
  });

  const handleResetSearch = useLastCallback(() => {
    onFilterChange('');
  });

  const handleTabKeyDown = useLastCallback((event: React.KeyboardEvent<HTMLButtonElement>) => {
    const { key } = event;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
    event.preventDefault();
    event.stopPropagation();

    const tab = key === 'Home' ? 'recents' : key === 'End' ? 'contacts'
      : activeTab === 'contacts' ? 'recents' : 'contacts';
    handleSwitchTab(tab);
    requestMeasure(() => {
      document.getElementById(`calls-tab-${tab}`)?.focus({ preventScroll: true });
    });
  });

  const isContactsTab = activeTab === 'contacts';
  const searchPlaceholder = lang(isContactsTab ? 'SearchFriends' : 'SearchCalls');

  return (
    <div className={styles.root} dir={lang.isRtl ? 'rtl' : undefined}>
      <div className={buildClassName('left-header', styles.header)}>
        <h3 className={styles.heading}>{lang('Calls')}</h3>
      </div>
      <div className={styles.controls}>
        <label className="visually-hidden" htmlFor="calls-search">{searchPlaceholder}</label>
        <SearchInput
          inputId="calls-search"
          className={styles.searchInput}
          placeholder={searchPlaceholder}
          value={filter}
          onChange={onFilterChange}
          onReset={handleResetSearch}
        />
        <div className={styles.tabs} role="tablist" aria-label={lang('Calls')}>
          <button
            id="calls-tab-recents"
            type="button"
            role="tab"
            className={buildClassName(styles.tab, !isContactsTab && styles.activeTab)}
            aria-selected={!isContactsTab}
            aria-controls="calls-panel"
            tabIndex={isContactsTab ? -1 : 0}
            onClick={() => handleSwitchTab('recents')}
            onKeyDown={handleTabKeyDown}
          >
            {lang('CallsRecent')}
          </button>
          <button
            id="calls-tab-contacts"
            type="button"
            role="tab"
            className={buildClassName(styles.tab, isContactsTab && styles.activeTab)}
            aria-selected={isContactsTab}
            aria-controls="calls-panel"
            tabIndex={isContactsTab ? 0 : -1}
            onClick={() => handleSwitchTab('contacts')}
            onKeyDown={handleTabKeyDown}
          >
            {lang('Contacts')}
          </button>
        </div>
      </div>
      <div
        id="calls-panel"
        className={styles.content}
        role="tabpanel"
        aria-labelledby={`calls-tab-${activeTab}`}
      >
        {isContactsTab ? (
          <ContactList filter={filter} isActive={isActive} withCallButtons />
        ) : (
          <CallHistory filter={filter} isActive={isActive} />
        )}
      </div>
    </div>
  );
};

export default memo(Calls);
