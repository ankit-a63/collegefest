export type UserRole =
  | 'super_admin'
  | 'event_coordinator'
  | 'finance_manager'
  | 'food_vendor'
  | 'gate_volunteer'
  | 'registration_manager'
  | 'cultural_team'
  | 'technical_team'
  | 'student';

export interface AuthUser {
  userId: number;
  email: string;
  name: string;
  role: UserRole;
  studentId?: number | null;
  participantId?: string | null;
  vendorId?: number | null;
  stallId?: number | null;
}

export interface FestEvent {
  id: number;
  slug: string;
  title: string;
  category: 'cultural' | 'technical';
  description: string;
  rules: string;
  venue: string;
  event_day: 'day_1' | 'day_2';
  start_time: string;
  end_time: string;
  participation_type: 'individual' | 'team' | 'both';
  min_team_size: number;
  max_team_size: number;
  max_participants: number;
  coordinator_name: string | null;
  coordinator_phone: string | null;
  prize_summary: string | null;
  registered_count?: number;
}

export interface Artist {
  id: number;
  name: string;
  role_title: string;
  performance_date: string;
  stage_name: string;
  slot_label: string;
  status_note: string | null;
  bio: string;
  is_featured: number;
}

export interface ScheduleItem {
  id: number;
  title: string;
  category: 'cultural' | 'technical' | 'star_night' | 'general';
  event_day: 'day_1' | 'day_2';
  start_time: string;
  end_time: string;
  venue: string;
  speaker_or_artist: string | null;
  description: string | null;
  is_featured: number;
  status: 'scheduled' | 'live' | 'completed' | 'tbd';
}

export interface Sponsor {
  id: number;
  name: string;
  tier: 'title' | 'platinum' | 'gold' | 'silver' | 'community';
  tagline: string | null;
  website_url: string | null;
  display_order: number;
}

export interface Announcement {
  id: number;
  title: string;
  message: string;
  priority: 'normal' | 'important' | 'urgent';
  target_audience: string;
  is_pinned: number;
  created_at: string;
}

export interface FoodStall {
  id: number;
  name: string;
  code: string;
  cuisine_type: string;
  location_zone: string;
  description: string | null;
  is_active: number;
}

export interface FoodItem {
  id: number;
  stall_id: number;
  stall_name?: string;
  name: string;
  description: string | null;
  category: string;
  price_inr: string | number;
  token_cost: number;
  stock_qty: number;
  is_veg: number;
  is_available: number;
}

export interface CampusZone {
  id: number;
  zone_code: string;
  name: string;
  zone_type: string;
  description: string;
  map_x: number;
  map_y: number;
  capacity: number;
}

export interface GalleryItem {
  id: number;
  title: string;
  media_type: 'photo' | 'video';
  category: string;
  media_url: string;
  caption: string | null;
}

export interface PublicOverviewResponse {
  info: {
    festName: string;
    eventType: string;
    tagline: string;
    dates: string[];
    starNightDate: string;
    countdownTargetIso: string;
    college: {
      officialName: string;
      portalTitle: string;
      affiliation: string;
      model: string;
      address: string;
      website: string;
      principal: string;
      emails: string[];
      phone: string;
      branches: string[];
      vision: string;
      mission: string;
    };
  };
  settings: Record<string, string>;
  stats: {
    activated_participants: number;
    total_events: number;
    total_stalls: number;
    star_night_checked_in: number;
  };
  events: FestEvent[];
  artists: Artist[];
  schedules: ScheduleItem[];
  sponsors: Sponsor[];
  announcements: Announcement[];
  stalls: FoodStall[];
  foodItems: FoodItem[];
  campusZones: CampusZone[];
  gallery: GalleryItem[];
}
