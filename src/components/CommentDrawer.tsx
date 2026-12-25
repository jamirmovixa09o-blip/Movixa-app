import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Trash2, Heart } from 'lucide-react';
import { Comment, Post, Reel, User } from '../types';
import { CommentReplyTarget } from '../utils/movixaEngagement';

interface CommentDrawerProps {
  target: Post | Reel | null;
  currentUser: User;
  highlightedCommentId?: string | null;
  onClose: () => void;
  onAddComment: (targetId: string, text: string, replyTarget?: CommentReplyTarget) => void;
  onToggleCommentLike?: (target: Post | Reel, comment: Comment) => void;
  onDeleteComment?: (targetId: string, commentId: string) => void;
}

export const CommentDrawer: React.FC<CommentDrawerProps> = ({
  target,
  currentUser,
  highlightedCommentId,
  onClose,
  onAddComment,
  onToggleCommentLike,
  onDeleteComment,
}) => {
  const [commentText, setCommentText] = useState('');
  const [replyingTo, setReplyingTo] = useState<CommentReplyTarget | null>(null);
  const [activeHighlight, setActiveHighlight] = useState<string | null>(null);
  const commentRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setReplyingTo(null);
    setCommentText('');
  }, [target?.id]);

  useEffect(() => {
    if (!highlightedCommentId || !target) {
      setActiveHighlight(null);
      return;
    }
    setActiveHighlight(highlightedCommentId);
    const scrollTimer = window.setTimeout(() => {
      const node = commentRefs.current[highlightedCommentId];
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
    const clearTimer = window.setTimeout(() => {
      setActiveHighlight((prev) => (prev === highlightedCommentId ? null : prev));
    }, 3200);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightedCommentId, target?.id, target?.comments?.length]);

  const threadedComments = useMemo(() => {
    const all = target?.comments || [];
    const byId = new Set(all.map((c) => c.id));
    const topLevel: Comment[] = [];
    const repliesByParent = new Map<string, Comment[]>();

    all.forEach((c) => {
      const parentId = c.parentCommentId && byId.has(c.parentCommentId) ? c.parentCommentId : '';
      if (parentId) {
        const list = repliesByParent.get(parentId) || [];
        list.push(c);
        repliesByParent.set(parentId, list);
      } else {
        topLevel.push(c);
      }
    });

    // Show oldest replies first within each thread for natural reading order
    repliesByParent.forEach((list, parentId) => {
      repliesByParent.set(parentId, [...list].reverse());
    });

    return { topLevel, repliesByParent };
  }, [target?.comments]);

  if (!target) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    onAddComment(target.id, commentText.trim(), replyingTo || undefined);
    setCommentText('');
    setReplyingTo(null);
  };

  const renderCommentRow = (comment: Comment, isReply = false) => {
    const canDelete =
      Boolean(onDeleteComment) &&
      (comment.authorId === currentUser.id || comment.username === currentUser.username);
    const isHighlighted = activeHighlight === comment.id;

    return (
      <div
        key={comment.id}
        ref={(el) => {
          commentRefs.current[comment.id] = el;
        }}
        className={`flex items-start justify-between gap-2.5 rounded-xl px-2 py-1.5 -mx-2 transition-colors duration-300 ${
          isReply ? 'ml-9' : ''
        } ${isHighlighted ? 'bg-pink-500/15 ring-1 ring-pink-500/40' : ''}`}
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <img
            src={comment.userAvatar}
            alt={comment.username}
            className={`${isReply ? 'w-7 h-7' : 'w-8 h-8'} rounded-full object-cover shrink-0`}
          />
          <div className="text-xs space-y-1 min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-white">{comment.username}</span>
              {comment.verified && (
                <span className="w-3 h-3 bg-blue-500 text-white rounded-full flex items-center justify-center text-[8px] font-bold">
                  ✓
                </span>
              )}
              <span className="text-zinc-500 text-[10px]">{comment.timestamp}</span>
            </div>
            <p className="text-zinc-200 leading-snug break-words">
              {comment.replyToUsername && (
                <span className="text-sky-400 font-medium mr-1">@{comment.replyToUsername}</span>
              )}
              {comment.text}
            </p>
            <div className="flex items-center gap-3 pt-0.5 text-[11px] text-zinc-500 font-medium">
              {comment.likesCount > 0 && (
                <span>
                  {comment.likesCount} {comment.likesCount === 1 ? 'like' : 'likes'}
                </span>
              )}
              {!('commentsDisabled' in target && target.commentsDisabled) && (
                <button
                  type="button"
                  onClick={() => {
                    setReplyingTo({
                      commentId: comment.id,
                      parentCommentId: comment.parentCommentId || comment.id,
                      authorId: comment.authorId,
                      authorUsername: comment.username,
                    });
                    inputRef.current?.focus();
                  }}
                  className="hover:text-zinc-300 transition-colors"
                >
                  Reply
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 pt-1">
          {onToggleCommentLike && (
            <button
              type="button"
              onClick={() => onToggleCommentLike(target, comment)}
              className="p-1.5 rounded-full hover:bg-zinc-900 transition-colors"
              aria-label={comment.isLiked ? 'Unlike comment' : 'Like comment'}
            >
              <Heart
                size={14}
                className={
                  comment.isLiked ? 'fill-pink-500 text-pink-500' : 'text-zinc-500 hover:text-zinc-300'
                }
              />
            </button>
          )}
          {canDelete && onDeleteComment && (
            <button
              type="button"
              onClick={() => onDeleteComment(target.id, comment.id)}
              className="p-1.5 text-zinc-500 hover:text-red-400 transition-colors rounded-full hover:bg-zinc-900"
              title="Delete comment"
              aria-label="Delete comment"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>
    );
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
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 rounded-full hover:bg-zinc-900"
            aria-label="Close comments"
          >
            <X size={18} />
          </button>
        </div>

        {/* COMMENTS LIST */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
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

          {/* Persisted User Comments & Replies */}
          {threadedComments.topLevel.length > 0 ? (
            threadedComments.topLevel.map((comment) => {
              const replies = threadedComments.repliesByParent.get(comment.id) || [];
              return (
                <div key={comment.id} className="space-y-2">
                  {renderCommentRow(comment, false)}
                  {replies.map((reply) => renderCommentRow(reply, true))}
                </div>
              );
            })
          ) : (
            <div className="py-12 text-center text-zinc-500 text-xs">
              No comments yet. Be the first to start the vibe!
            </div>
          )}
        </div>

        {/* ADD COMMENT / REPLY INPUT */}
        {'commentsDisabled' in target && target.commentsDisabled ? (
          <div className="p-4 border-t border-zinc-800 bg-black text-center text-xs text-zinc-500">
            Comments are turned off for this post.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="border-t border-zinc-800 bg-black">
            {replyingTo && (
              <div className="px-4 py-2 bg-zinc-900/90 border-b border-zinc-800 flex items-center justify-between text-xs text-zinc-300">
                <span>
                  Replying to <span className="font-semibold text-white">@{replyingTo.authorUsername}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  className="text-zinc-400 hover:text-white p-0.5"
                  aria-label="Cancel reply"
                >
                  <X size={14} />
                </button>
              </div>
            )}
            <div className="p-3 flex items-center gap-3">
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
              <input
                ref={inputRef}
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={
                  replyingTo
                    ? `Reply to @${replyingTo.authorUsername}...`
                    : `Add a comment for ${target.username}...`
                }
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
