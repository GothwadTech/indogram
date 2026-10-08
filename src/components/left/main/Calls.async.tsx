import type { OwnProps } from './Calls';

import { Bundles } from '../../../util/moduleLoader';

import useModuleLoader from '../../../hooks/useModuleLoader';

import Loading from '../../ui/Loading';

const CallsAsync = (props: OwnProps) => {
  const Calls = useModuleLoader(Bundles.Extra, 'Calls');

  return Calls ? <Calls {...props} /> : <Loading />;
};

export default CallsAsync;
