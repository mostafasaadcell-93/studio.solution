import {
  Bot, Camera, CirclePlay, Clapperboard, Megaphone, Newspaper, PenTool, Scissors, Sofa, Sparkles, Target, TrendingUp, Video, type LucideIcon,
} from 'lucide-react-native';

import { DroneIcon } from '@/components/ui';
import { colors } from '@/theme/tokens';

const icons: Record<string, LucideIcon> = {
  camera: Camera,
  video: Video,
  scissors: Scissors,
  'pen-tool': PenTool,
  clapperboard: Clapperboard,
  sparkles: Sparkles,
  'play-circle': CirclePlay,
  megaphone: Megaphone,
  'trending-up': TrendingUp,
  newspaper: Newspaper,
  target: Target,
  sofa: Sofa,
  bot: Bot,
};

export function CategoryIcon({ name, size = 24, color = colors.ink }: { name: string; size?: number; color?: string }) {
  if (name === 'drone') return <DroneIcon size={size} color={color} />;
  const Icon = icons[name] ?? Camera;
  return <Icon size={size} color={color} strokeWidth={1.8} />;
}
