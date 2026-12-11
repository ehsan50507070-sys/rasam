import { faAdminResources } from './fa/admin';
import { faHealthTestsResources } from './fa/healthTests';
import { faPublicResources } from './fa/public';

export { faAdminResources, faHealthTestsResources, faPublicResources };

export const faResources = {
  ...faPublicResources,
  ...faAdminResources,
  ...faHealthTestsResources,
} as const;

export type ResourceKey = keyof typeof faResources;
