// ไอคอน Lucide เฉพาะที่ใช้จริง นำเข้าทีละไฟล์เพื่อไม่ให้ไอคอนทั้งชุดติดไปในแอป
import type { LucideIcon } from 'lucide-react-native';
import Activity from 'lucide-react-native/icons/activity';
import BatteryCharging from 'lucide-react-native/icons/battery-charging';
import SearchX from 'lucide-react-native/icons/search-x';
import Signal from 'lucide-react-native/icons/signal';
import Eraser from 'lucide-react-native/icons/eraser';
import ScanFace from 'lucide-react-native/icons/scan-face';
import ScrollText from 'lucide-react-native/icons/scroll-text';
import Percent from 'lucide-react-native/icons/percent';
import LogIn from 'lucide-react-native/icons/log-in';
import GitCompare from 'lucide-react-native/icons/git-compare';
import Square from 'lucide-react-native/icons/square';
import ArrowDownRight from 'lucide-react-native/icons/arrow-down-right';
import ArrowUpRight from 'lucide-react-native/icons/arrow-up-right';
import BatteryLow from 'lucide-react-native/icons/battery-low';
import BatteryMedium from 'lucide-react-native/icons/battery-medium';
import Bluetooth from 'lucide-react-native/icons/bluetooth';
import BluetoothOff from 'lucide-react-native/icons/bluetooth-off';
import BluetoothSearching from 'lucide-react-native/icons/bluetooth-searching';
import Brain from 'lucide-react-native/icons/brain';
import Building2 from 'lucide-react-native/icons/building-2';
import CalendarDays from 'lucide-react-native/icons/calendar-days';
import Check from 'lucide-react-native/icons/check';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import CircleDashed from 'lucide-react-native/icons/circle-dashed';
import CircleHelp from 'lucide-react-native/icons/circle-help';
import CircleUserRound from 'lucide-react-native/icons/circle-user-round';
import CircleX from 'lucide-react-native/icons/circle-x';
import Clock from 'lucide-react-native/icons/clock';
import Cloud from 'lucide-react-native/icons/cloud';
import CloudOff from 'lucide-react-native/icons/cloud-off';
import Database from 'lucide-react-native/icons/database';
import Download from 'lucide-react-native/icons/download';
import Droplet from 'lucide-react-native/icons/droplet';
import Dumbbell from 'lucide-react-native/icons/dumbbell';
import ExternalLink from 'lucide-react-native/icons/external-link';
import Eye from 'lucide-react-native/icons/eye';
import EyeOff from 'lucide-react-native/icons/eye-off';
import FileText from 'lucide-react-native/icons/file-text';
import Flame from 'lucide-react-native/icons/flame';
import FlaskConical from 'lucide-react-native/icons/flask-conical';
import Footprints from 'lucide-react-native/icons/footprints';
import Globe from 'lucide-react-native/icons/globe';
import Goal from 'lucide-react-native/icons/goal';
import Heart from 'lucide-react-native/icons/heart';
import HeartPulse from 'lucide-react-native/icons/heart-pulse';
import Hourglass from 'lucide-react-native/icons/hourglass';
import House from 'lucide-react-native/icons/house';
import Info from 'lucide-react-native/icons/info';
import KeyRound from 'lucide-react-native/icons/key-round';
import Languages from 'lucide-react-native/icons/languages';
import Link2 from 'lucide-react-native/icons/link-2';
import List from 'lucide-react-native/icons/list';
import LoaderCircle from 'lucide-react-native/icons/loader-circle';
import Lock from 'lucide-react-native/icons/lock';
import LogOut from 'lucide-react-native/icons/log-out';
import Mail from 'lucide-react-native/icons/mail';
import Minus from 'lucide-react-native/icons/minus';
import Moon from 'lucide-react-native/icons/moon';
import Palette from 'lucide-react-native/icons/palette';
import Pencil from 'lucide-react-native/icons/pencil';
import Plus from 'lucide-react-native/icons/plus';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import Route from 'lucide-react-native/icons/route';
import Ruler from 'lucide-react-native/icons/ruler';
import Scale from 'lucide-react-native/icons/scale';
import ScanSearch from 'lucide-react-native/icons/scan-search';
import Search from 'lucide-react-native/icons/search';
import Send from 'lucide-react-native/icons/send';
import Settings from 'lucide-react-native/icons/settings';
import Share from 'lucide-react-native/icons/share';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Sigma from 'lucide-react-native/icons/sigma';
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal';
import Smartphone from 'lucide-react-native/icons/smartphone';
import Stethoscope from 'lucide-react-native/icons/stethoscope';
import Thermometer from 'lucide-react-native/icons/thermometer';
import Timer from 'lucide-react-native/icons/timer';
import Trash2 from 'lucide-react-native/icons/trash-2';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import Undo2 from 'lucide-react-native/icons/undo-2';
import Unplug from 'lucide-react-native/icons/unplug';
import Upload from 'lucide-react-native/icons/upload';
import UserRound from 'lucide-react-native/icons/user-round';
import Watch from 'lucide-react-native/icons/watch';
import WifiOff from 'lucide-react-native/icons/wifi-off';
import Wind from 'lucide-react-native/icons/wind';
import X from 'lucide-react-native/icons/x';

import { useColors } from './theme';
import type { Tone } from './tokens';

const ICONS = {
  activity: Activity, 'battery-charging': BatteryCharging, 'search-x': SearchX, signal: Signal, eraser: Eraser,
  'scan-face': ScanFace, 'scroll-text': ScrollText, percent: Percent, 'log-in': LogIn, 'git-compare': GitCompare, square: Square,
  'arrow-down-right': ArrowDownRight, 'arrow-up-right': ArrowUpRight, 'battery-low': BatteryLow, 'battery-medium': BatteryMedium,
  bluetooth: Bluetooth, 'bluetooth-off': BluetoothOff, 'bluetooth-searching': BluetoothSearching, brain: Brain,
  'building-2': Building2, 'calendar-days': CalendarDays, check: Check, 'chevron-down': ChevronDown, 'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight, 'circle-check': CircleCheck, 'circle-dashed': CircleDashed, 'circle-help': CircleHelp,
  'circle-user-round': CircleUserRound, 'circle-x': CircleX, clock: Clock, cloud: Cloud, 'cloud-off': CloudOff,
  database: Database, download: Download, droplet: Droplet, dumbbell: Dumbbell, 'external-link': ExternalLink, eye: Eye, 'eye-off': EyeOff,
  'file-text': FileText, flame: Flame, 'flask-conical': FlaskConical, footprints: Footprints, globe: Globe, goal: Goal,
  heart: Heart, 'heart-pulse': HeartPulse, hourglass: Hourglass, house: House, info: Info, 'key-round': KeyRound,
  languages: Languages, 'link-2': Link2, list: List, 'loader-circle': LoaderCircle, lock: Lock, 'log-out': LogOut, mail: Mail,
  minus: Minus, moon: Moon, palette: Palette, pencil: Pencil, plus: Plus, 'refresh-cw': RefreshCw, route: Route, ruler: Ruler,
  scale: Scale, 'scan-search': ScanSearch, search: Search, send: Send, settings: Settings, share: Share,
  'shield-check': ShieldCheck, sigma: Sigma, 'sliders-horizontal': SlidersHorizontal, smartphone: Smartphone,
  stethoscope: Stethoscope, thermometer: Thermometer, timer: Timer, 'trash-2': Trash2, 'triangle-alert': TriangleAlert,
  'undo-2': Undo2, unplug: Unplug, upload: Upload, 'user-round': UserRound, watch: Watch, 'wifi-off': WifiOff, wind: Wind, x: X,
} as const satisfies Record<string, LucideIcon>;
export type IconName = keyof typeof ICONS;

export interface IconProps {
  name: IconName;
  size?: number;
  tone?: Tone;
  stroke?: number;
}

/** ไอคอนเป็นภาพประกอบเสมอ ความหมายอยู่ในข้อความข้าง ๆ หรือชื่อของปุ่ม */
export function Icon({ name, size = 24, tone = 'text', stroke = 1.75 }: IconProps) {
  const c = useColors();
  const Shape = ICONS[name];
  return <Shape size={size} color={c[tone]} strokeWidth={stroke} aria-hidden />;
}
