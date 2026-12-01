export type Author = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_verified: boolean;
  badge_text: string | null;
  /** Закрытый аккаунт: посты видны только подписчикам. */
  is_private?: boolean;
};

export type Profile = Author & {
  phone: string | null;
  bio: string;
  banner_url: string | null;
  is_private: boolean;
  created_at: string;
};

export type Post = {
  id: string;
  user_id: string;
  content: string;
  media_url: string | null;
  media_type: "image" | "video" | null;
  created_at: string;
  is_pinned: boolean;
  views: number;
  author: Author;
  like_count: number;
  comment_count: number;
  repost_count: number;
  liked_by_me: boolean;
  reposted_by_me: boolean;
  bookmarked_by_me: boolean;
};

export type Comment = {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author: Author;
};

export type NotificationType = "like" | "comment" | "repost" | "follow";

export type NotificationItem = {
  id: string;
  type: NotificationType;
  actor: Author;
  post: { id: string; content: string } | null;
  created_at: string;
};

export type Message = {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
};

export type Conversation = {
  user: Author;
  lastMessage: string;
  lastAt: string;
  unread: number;
};
