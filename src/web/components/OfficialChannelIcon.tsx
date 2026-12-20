import { PlatformIcon, type PlatformIconProps } from './PlatformIcon';

export type OfficialChannelIconProps = PlatformIconProps;

/**
 * Backward-compatible alias delegating to the unified PlatformIcon component.
 */
export function OfficialChannelIcon(props: OfficialChannelIconProps) {
  return <PlatformIcon {...props} />;
}
