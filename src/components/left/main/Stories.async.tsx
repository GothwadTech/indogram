import type { OwnProps } from './Stories';

import { Bundles } from '../../../util/moduleLoader';

import useModuleLoader from '../../../hooks/useModuleLoader';

import Loading from '../../ui/Loading';

const StoriesAsync = (props: OwnProps) => {
  const Stories = useModuleLoader(Bundles.Extra, 'Stories');

  return Stories ? <Stories {...props} /> : <Loading />;
};

export default StoriesAsync;
