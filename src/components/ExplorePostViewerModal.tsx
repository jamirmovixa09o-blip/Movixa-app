import React, { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Post, User } from '../types';
import { FeedPostCard } from './FeedPostCard';
import { useBackHandler } from '../utils/backNavigation';
import { audioFocusManager } from '../utils/audioFocusManager';

interface ExplorePostViewerModalProps {
  post: Post;
  currentUser: User;
  isSuspended?: boolean;
  onClose: () => void;
  onLike: (postId: string) => void;
  onSave: (postId: string) => void;
  onOpenComments: (post: Post) => void;
  onShare: (post: Post) => void;
  onAddComment: (postId: string, text: string) => void;
  onSelectLocation: (loc: { name: string; lat: number; lng: number }) => void;
  onUpdatePost: (postId: string, patch: Partial<Post>) => void;
  onDeletePost: (postId: string) => void;
}

export const ExplorePostViewerModal: React.FC<ExplorePostViewerModalProps> = ({
  post,
  currentUser,
  isSuspended = false,
  onClose,
  onLike,
  onSave,
  onOpenComments,
  onShare,
  onAddComment,
  onSelectLocation,
  onUpdatePost,
  onDeletePost,
}) => {
  useBackHandler(
    true,
    () => {
      audioFocusManager.stopAll();
      onClose();
    },
    22
  );

  useEffect(() => {
    return () => {
      audioFocusManager.releaseFocus(`feed_post_${post.id}`);
    };
  }, [post.id]);

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-full bg-black text-white flex flex-col overflow-hidden">
      {/* Top Bar */}
      <div className="shrink-0 flex items-center gap-3 px-3 pt-[max(env(safe-area-inset-top),10px)] pb-3 border-b border-zinc-900 bg-black/95 backdrop-blur-md">
        <button
          type="button"
          onClick={() => {
            audioFocusManager.stopAll();
            onClose();
          }}
          aria-label="Back to Explore"
          className="p-1.5 rounded-full text-white hover:bg-zinc-900 active:scale-95 transition-all"
        >
          <ArrowLeft size={22} />
        </button>
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-white leading-tight">Explore</h2>
          <p className="text-[11px] text-zinc-400 truncate">@{post.username}</p>
        </div>
      </div>

      {/* Scrollable Full Post View */}
      <div className="flex-1 overflow-y-auto overscroll-contain pb-[max(env(safe-area-inset-bottom),24px)]">
        <div className="max-w-lg mx-auto w-full">
          <FeedPostCard
            post={post}
            currentUser={currentUser}
            isSuspended={isSuspended}
            onLike={onLike}
            onSave={onSave}
            onOpenComments={onOpenComments}
            onShare={onShare}
            onAddComment={onAddComment}
            onSelectLocation={onSelectLocation}
            onUpdatePost={onUpdatePost}
            onDeletePost={(postId) => {
              onDeletePost(postId);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
};
