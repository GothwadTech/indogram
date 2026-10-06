import { memo } from '../../lib/teact/teact';

import { IS_TAURI } from '../../util/browser/globalEnvironment';
import { setDemoMode } from '../../util/demoMode';

import useLang from '../../hooks/useLang';
import useLastCallback from '../../hooks/useLastCallback';

import Button from '../ui/Button';

// Opens the app with sample data instead of a real account. The reload is required because
// the mocked client is picked when the API initializes.
const DemoLoginButton = () => {
  const lang = useLang();

  const handleClick = useLastCallback(() => {
    setDemoMode(true);
    window.location.reload();
  });

  // The desktop app has no login screen flow for demo data
  if (IS_TAURI) {
    return undefined;
  }

  return (
    <Button className="auth-button" isText ripple onClick={handleClick}>
      {lang('LoginDemo')}
    </Button>
  );
};

export default memo(DemoLoginButton);
