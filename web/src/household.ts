export interface Person { user_id: string; name: string; role: "owner" | "member"; joined_at: string; is_me: boolean }
export interface HouseholdSummary { id: string; name: string; role: "owner" | "member"; members: number; is_current: boolean }
