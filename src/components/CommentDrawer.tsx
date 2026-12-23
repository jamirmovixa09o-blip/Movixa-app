import React, { useState } from 'react';
import { X, Trash2 } from 'lucide-react';
import { Post, Reel, User } from '../types';

interface CommentDrawerProps {
  target: Post | Reel | null;
  currentUser: User;
  onClose: () => void;
  onAddComment: (targetId: string, text: string) => void;
  onDeleteComment?: (targetId: string, commentId: string) => void;
}

export const CommentDrawer: React.FC<CommentDrawerProps> = ({
  target,
  currentUser,
  onClose,
  onAddComment,
  onDeleteComment,
}) => {
  const [commentText, setCommentText] = useState('');

  if (!target) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    onAddComment(target.id, commentText.trim());
    setCommentText('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4 select-none">
      <div className="w-full max-w-lg bg-zinc-950 border border-zinc-800 rounded-t-2xl md:rounded-2xl max-h-[85vh] h-[650px] flex flex-col overflow-hidden shadow-2xl">
        {/* HEADER */}
        <div className="p-3.5 border-b border-zinc-800 flex items-center justify-between">
          <span className="font-bold text-sm text-white">
            {'commentsDisabled' in target && target.commentsDisabled
              ? 'Comments'
              : `Comments (${target.comments.length})`}
          </span>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 rounded-full hover:bg-zinc-900"
          >
            <X size={18} />
          </button>
        </div>

        {/* COMMENTS LIST */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Original Post Caption */}
          <div className="flex items-start gap-3 pb-3 border-b border-zinc-900">
            <img
              src={target.userAvatar}
              alt={target.username}
              className="w-9 h-9 rounded-full object-cover shrink-0"
            />
            <div className="text-xs leading-relaxed">
              <span className="font-bold text-white mr-1.5">{target.username}</span>
              <span className="text-zinc-200">{target.caption}</span>
            </div>
          </div>

          {/* Persisted User Comments */}
          {target.comments && target.comments.length > 0 ? (
            target.comments.map((comment) => {
              const canDelete =
                Boolean(onDeleteComment) &&
                (comment.authorId === currentUser.id ||
                  comment.username === currentUser.username);
              return (
                <div key={comment.id} className="flex items-start justify-between gap-3 group">
                  <div className="flex items-start gap-3 min-w-0">
                    <img
                      src={comment.userAvatar}
                      alt={comment.username}
                      className="w-8 h-8 rounded-full object-cover shrink-0"
                    />
                    <div className="text-xs space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-white">{comment.username}</span>
                        {comment.verified && (
                          <span className="w-3 h-3 bg-blue-500 text-white rounded-full flex items-center justify-center text-[8px] font-bold">
                            ✓
                          </span>
                        )}
                        <span className="text-zinc-500 text-[10px]">{comment.timestamp}</span>
                      </div>
                      <p className="text-zinc-200 leading-snug break-words">{comment.text}</p>
                    </div>
                  </div>

                  {canDelete && onDeleteComment && (
                    <button
                      type="button"
                      onClick={() => onDeleteComment(target.id, comment.id)}
                      className="p-1.5 text-zinc-500 hover:text-red-400 transition-colors shrink-0 rounded-full hover:bg-zinc-900"
                      title="Delete comment"
                      aria-label="Delete comment"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              );
            })
          ) : (
            <div className="py-12 text-center text-zinc-500 text-xs">
              No comments yet. Be the first to start the vibe!
            </div>
          )}
        </div>

        {/* ADD COMMENT INPUT */}
        {'commentsDisabled' in target && target.commentsDisabled ? (
          <div className="p-4 border-t border-zinc-800 bg-black text-center text-xs text-zinc-500">
            Comments are turned off for this post.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-3 border-t border-zinc-800 bg-black">
            <div className="flex items-center gap-3">
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={`Add a comment for ${target.username}...`}
                maxLength={500}
                className="flex-1 bg-zinc-900 border border-zinc-800 rounded-full px-4 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
              />
              {commentText.trim() && (
                <button
                  type="submit"
                  className="text-pink-500 hover:text-pink-400 font-semibold text-xs px-2"
                >
                  Post
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
