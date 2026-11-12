export type Role = 'MEMBER' | 'TRAINER' | 'RECEPTIONIST' | 'ADMIN';
export type Money = string | number;

export interface UserLite {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string | null;
  avatar?: string | null;
  status?: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
}

export interface MemberProfile {
  id: string;
  userId: string;
  dateOfBirth?: string | null;
  gender?: string | null;
  address?: string | null;
  emergencyContact?: string | null;
  emergencyPhone?: string | null;
  qrToken?: string;
  user?: UserLite;
}

export interface Me extends UserLite {
  email: string;
  role: Role;
  createdAt: string;
  permissions: string[];
  memberProfile?: MemberProfile | null;
  staffProfile?: { id: string; position?: string | null; bio?: string | null; trainer?: { id: string } | null } | null;
}

export interface Plan {
  id: string;
  name: string;
  description?: string | null;
  price: Money;
  duration: number;
  type: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'DAY_PASS';
  benefits?: string | null;
  restrictions?: string | null;
  isActive: boolean;
  _count?: { memberships: number };
}

export type PaymentMethod = 'CASH' | 'GCASH' | 'MAYA' | 'BANK_TRANSFER' | 'ONLINE';
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';

export interface Payment {
  id: string;
  membershipId: string;
  amount: Money;
  method: PaymentMethod;
  status: PaymentStatus;
  transactionId?: string | null;
  notes?: string | null;
  paidAt?: string | null;
  createdAt: string;
  membership?: Membership;
}

export interface Membership {
  id: string;
  memberProfileId: string;
  membershipPlanId: string;
  startDate: string;
  endDate: string;
  status: 'PENDING' | 'ACTIVE' | 'EXPIRED' | 'SUSPENDED' | 'CANCELLED';
  createdAt: string;
  membershipPlan: Plan;
  payments?: Payment[];
  memberProfile?: MemberProfile;
}

export interface TrainerUser {
  id: string;
  firstName: string;
  lastName: string;
  avatar?: string | null;
  email?: string;
  phone?: string | null;
  status?: string;
}

export interface Trainer {
  id: string;
  specialties?: string | null;
  certifications?: string | null;
  experience?: number | null;
  isActive: boolean;
  bio?: string | null;
  position?: string | null;
  user: TrainerUser;
  staffProfile?: { id: string; position?: string | null; bio?: string | null; user: TrainerUser };
  classes?: GymClass[];
  _count?: { classes: number; trainingSessions: number };
}

export interface GymClass {
  id: string;
  name: string;
  description?: string | null;
  trainerId: string;
  schedule: string;
  duration: number;
  capacity: number;
  type?: string | null;
  isActive: boolean;
  bookedCount: number;
  waitlistCount: number;
  trainer?: { id: string; firstName?: string; lastName?: string; avatar?: string | null; staffProfile?: { user: TrainerUser } };
}

export type BookingStatus = 'BOOKED' | 'WAITLISTED' | 'CANCELLED' | 'ATTENDED' | 'NO_SHOW';

export interface Booking {
  id: string;
  classId: string;
  memberProfileId: string;
  status: BookingStatus;
  bookedAt: string;
  class: GymClass;
  memberProfile?: MemberProfile & { user: UserLite };
}

export interface TrainingSession {
  id: string;
  memberProfileId: string;
  trainerId: string;
  schedule: string;
  duration: number;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  notes?: string | null;
  trainer: Trainer & { staffProfile: { user: TrainerUser } };
  memberProfile?: MemberProfile & { user: UserLite };
}

export interface Exercise {
  id?: string;
  name: string;
  sets?: number | string | null;
  reps?: string | null;
  weight?: string | null;
  notes?: string | null;
}

export interface WorkoutPlan {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  updatedAt: string;
  exercises: Exercise[];
}

export interface ProgressEntry {
  id: string;
  weight?: Money | null;
  bodyFat?: Money | null;
  muscleMass?: Money | null;
  waist?: Money | null;
  chest?: Money | null;
  arms?: Money | null;
  legs?: Money | null;
  notes?: string | null;
  recordedAt: string;
}

export interface Goal {
  id: string;
  title: string;
  targetValue?: Money | null;
  currentValue?: Money | null;
  unit?: string | null;
  deadline?: string | null;
  status: 'ACTIVE' | 'ACHIEVED' | 'ABANDONED';
  createdAt: string;
}

export interface Attendance {
  id: string;
  memberProfileId: string;
  checkInTime: string;
  checkOutTime?: string | null;
  method: string;
  memberProfile?: MemberProfile & { user: UserLite };
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export interface Settings {
  id: string;
  gymName: string;
  tagline?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  openingHours?: string | null;
  about?: string | null;
  logo?: string | null;
  heroTitle?: string | null;
  heroHighlight?: string | null;
  heroSubtitle?: string | null;
  facebookUrl?: string | null;
  instagramUrl?: string | null;
}

export interface Product {
  id: string;
  name: string;
  description?: string | null;
  price: Money;
  category: string;
  image?: string | null;
  stock: number;
  lowStockThreshold: number;
  isActive: boolean;
}

export interface Paged<T> {
  total: number;
  page: number;
  pageSize: number;
  items: T[];
}
