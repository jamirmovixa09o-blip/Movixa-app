import React, { useState } from 'react';
import {
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Volume2,
  Pause,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { Post, User } from '../types';
import confetti from 'canvas-confetti';

// Shared active-audio coordinator so only one feed post plays music at a time
let activePostAudioStopper: (() => void) | null = null;

interface FeedPostCardProps {
  post: Post;
  currentUser: User;
  onLike: (postId: string) => void;
  onSave: (postId: string) => void;
  onOpenComments: (post: Post) => void;
  onShare: (post: Post) => void;
  onSelectLocation?: (location: { name: string; lat: number; lng: number }) => void;
  onAddComment: (postId: string, text: string) => void;
}

export const FeedPostCard: React.FC<FeedPostCardProps> = ({
  post,
  currentUser,
  onLike,
  onSave,
  onOpenComments,
  onShare,
  onSelectLocation,
  onAddComment,
}) => {
  const [currentImageIdx, setCurrentImageIdx] = useState(0);
  const [showHeartPop, setShowHeartPop] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [lastTap, setLastTap] = useState(0);
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [isMusicBuffering, setIsMusicBuffering] = useState(false);
  const [musicError, setMusicError] = useState(false);
  const postAudioRef = React.useRef<HTMLAudioElement | null>(null);

  const stopPostMusic = React.useCallback(() => {
    if (postAudioRef.current) {
      postAudioRef.current.pause();
      postAudioRef.current.currentTime = 0;
    }
    setIsMusicPlaying(false);
    setIsMusicBuffering(false);
    setMusicError(false);
  }, []);

  React.useEffect(() => {
    return () => {
      if (activePostAudioStopper === stopPostMusic) {
        activePostAudioStopper = null;
      }
      if (postAudioRef.current) {
        postAudioRef.current.pause();
        postAudioRef.current.removeAttribute('src');
        postAudioRef.current.load();
        postAudioRef.current = null;
      }
    };
  }, [stopPostMusic]);

  const handleTogglePostMusic = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!post.musicPreviewUrl) return;

    if (isMusicPlaying || isMusicBuffering) {
      stopPostMusic();
      if (activePostAudioStopper === stopPostMusic) {
        activePostAudioStopper = null;
      }
      return;
    }

    if (activePostAudioStopper && activePostAudioStopper !== stopPostMusic) {
      activePostAudioStopper();
    }
    activePostAudioStopper = stopPostMusic;

    if (!postAudioRef.current) {
      const audio = new Audio();
      audio.loop = true;
      audio.addEventListener('playing', () => {
        setIsMusicBuffering(false);
        setIsMusicPlaying(true);
        setMusicError(false);
      });
      audio.addEventListener('waiting', () => {
        setIsMusicBuffering(true);
      });
      audio.addEventListener('error', () => {
        setIsMusicPlaying(false);
        setIsMusicBuffering(false);
        setMusicError(true);
      });
      postAudioRef.current = audio;
    }

    setMusicError(false);
    setIsMusicBuffering(true);
    postAudioRef.current.src = post.musicPreviewUrl;
    postAudioRef.current.currentTime = 0;
    postAudioRef.current.load();
    postAudioRef.current
      .play()
      .then(() => {
        setIsMusicBuffering(false);
        setIsMusicPlaying(true);
      })
      .catch(() => {
        setIsMusicBuffering(false);
        setIsMusicPlaying(false);
        setMusicError(true);
      });
  };

  const handleDoubleTap = () => {
    const now = Date.now();
    if (now - lastTap < 300) {
      if (!post.isLiked) {
        onLike(post.id);
      }
      setShowHeartPop(true);
      setTimeout(() => setShowHeartPop(false), 900);
      try {
        confetti({
          particleCount: 25,
          spread: 45,
          origin: { y: 0.6 },
          colors: ['#ff2d55', '#ff375f'],
        });
      } catch {
        // ignore
      }
    }
    setLastTap(now);
  };

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentInput.trim()) return;
    onAddComment(post.id, commentInput.trim());
    setCommentInput('');
  };

  const nextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentImageIdx < post.images.length - 1) {
      setCurrentImageIdx((prev) => prev + 1);
    }
  };

  const prevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentImageIdx > 0) {
      setCurrentImageIdx((prev) => prev - 1);
    }
  };

  return (
    <article className="w-full max-w-[500px] mx-auto bg-black border-b border-zinc-800/80 pb-4 mb-4 select-none">
      {/* POST HEADER */}
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full p-[2px] bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600">
            <img
              src={post.userAvatar}
              alt={post.username}
              className="w-full h-full object-cover rounded-full border border-black"
            />
          </div>

          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-sm text-white hover:opacity-80 cursor-pointer">
                {post.username}
              </span>
              {post.verified && (
                <span className="w-3.5 h-3.5 bg-blue-500 text-white rounded-full flex items-center justify-center text-[9px] font-bold">
                  ✓
                </span>
              )}
              <span className="text-zinc-500 text-xs font-normal">• {post.timestamp}</span>
            </div>

            {post.location && (
              <button
                onClick={() => onSelectLocation && onSelectLocation(post.location!)}
                className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-pink-400 transition-colors"
                title="View on Google Maps"
              >
                <MapPin size={11} className="text-pink-500 shrink-0" />
                <span className="truncate max-w-[200px]">{post.location.name}</span>
              </button>
            )}
          </div>
        </div>

        <button className="text-zinc-400 hover:text-white p-1">
          <MoreHorizontal size={18} />
        </button>
      </div>

      {/* MEDIA CAROUSEL CONTAINER */}
      <div
        className="relative w-full aspect-square bg-zinc-950 overflow-hidden cursor-pointer"
        onClick={handleDoubleTap}
      >
        <img
          src={post.images[currentImageIdx]}
          alt={post.caption}
          className="w-full h-full object-cover select-none"
        />

        {/* Double-tap bursting heart */}
        {showHeartPop && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
            <Heart size={100} className="fill-red-500 text-red-500 animate-pop-heart drop-shadow-2xl" />
          </div>
        )}

        {/* Multi-image indicators and navigation */}
        {post.images.length > 1 && (
          <>
            {/* Top-right index counter */}
            <div className="absolute top-3 right-3 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded-full text-xs font-medium text-white/90">
              {currentImageIdx + 1}/{post.images.length}
            </div>

            {/* Prev arrow */}
            {currentImageIdx > 0 && (
              <button
                onClick={prevImage}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm transition-all"
              >
                <ChevronLeft size={18} />
              </button>
            )}

            {/* Next arrow */}
            {currentImageIdx < post.images.length - 1 && (
              <button
                onClick={nextImage}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm transition-all"
              >
                <ChevronRight size={18} />
              </button>
            )}

            {/* Bottom Dots Indicator */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10">
              {post.images.map((_, idx) => (
                <div
                  key={idx}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === currentImageIdx ? 'w-4 bg-pink-500' : 'w-1.5 bg-white/50'
                  }`}
                />
              ))}
            </div>
          </>
        )}

        {/* Music track ticker (interactive when a real preview URL is attached) */}
        {post.musicTrack &&
          (post.musicPreviewUrl ? (
            <button
              type="button"
              onClick={handleTogglePostMusic}
              aria-label={isMusicPlaying ? 'Pause post music' : 'Play post music'}
              className="absolute bottom-2.5 left-3 bg-black/70 hover:bg-black/85 backdrop-blur-md px-2.5 py-1 rounded-full text-[11px] text-white flex items-center gap-1.5 border border-white/15 transition-colors"
            >
              {isMusicBuffering ? (
                <Loader2 size={12} className="text-pink-400 animate-spin shrink-0" />
              ) : musicError ? (
                <RotateCcw size={12} className="text-rose-400 shrink-0" />
              ) : isMusicPlaying ? (
                <Pause size={12} className="text-pink-400 fill-pink-400 shrink-0" />
              ) : (
                <Volume2 size={12} className="text-pink-400 shrink-0" />
              )}
              <span className="truncate max-w-[170px]">
                {musicError ? 'Tap to retry audio' : post.musicTrack}
              </span>
            </button>
          ) : (
            <div className="absolute bottom-2.5 left-3 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full text-[11px] text-white flex items-center gap-1.5">
              <Volume2 size={12} className="text-pink-400 shrink-0" />
              <span className="truncate max-w-[170px]">{post.musicTrack}</span>
            </div>
          ))}
      </div>

      {/* ACTION BAR */}
      <div className="px-3 pt-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            {/* Like */}
            <button
              onClick={() => onLike(post.id)}
              className="text-white hover:opacity-75 transition-transform active:scale-125"
              title="Like"
            >
              <Heart
                size={24}
                className={post.isLiked ? 'fill-red-500 text-red-500 scale-105' : 'text-white'}
              />
            </button>

            {/* Comment */}
            <button
              onClick={() => onOpenComments(post)}
              className="text-white hover:opacity-75 transition-transform active:scale-115"
              title="Comment"
            >
              <MessageCircle size={24} />
            </button>

            {/* Share */}
            <button
              onClick={() => onShare(post)}
              className="text-white hover:opacity-75 transition-transform active:scale-115"
              title="Share"
            >
              <Send size={22} className="-rotate-12" />
            </button>
          </div>

          {/* Bookmark */}
          <button
            onClick={() => onSave(post.id)}
            className="text-white hover:opacity-75 transition-transform active:scale-115"
            title="Save"
          >
            <Bookmark
              size={24}
              className={post.isSaved ? 'fill-white text-white' : 'text-white'}
            />
          </button>
        </div>

        {/* LIKES COUNT */}
        <div className="mt-2.5 font-semibold text-sm text-white">
          {post.likesCount.toLocaleString()} likes
        </div>

        {/* CAPTION */}
        <div className="mt-1.5 text-sm text-white leading-snug">
          <span className="font-semibold mr-2">{post.username}</span>
          <span className="text-zinc-200">
            {isExpanded || post.caption.length < 90
              ? post.caption
              : `${post.caption.slice(0, 90)}...`}
          </span>
          {post.caption.length >= 90 && (
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="text-zinc-500 hover:text-zinc-300 ml-1 font-medium text-xs"
            >
              {isExpanded ? 'less' : 'more'}
            </button>
          )}
        </div>

        {/* COMMENTS LINK */}
        {post.commentsCount > 0 && (
          <button
            onClick={() => onOpenComments(post)}
            className="mt-1.5 text-xs text-zinc-500 hover:text-zinc-300 transition-colors block"
          >
            View all {post.commentsCount} comments
          </button>
        )}

        {/* INLINE QUICK COMMENT */}
        <form onSubmit={handleCommentSubmit} className="mt-2.5 flex items-center justify-between border-t border-zinc-900 pt-2 text-sm">
          <input
            type="text"
            value={commentInput}
            onChange={(e) => setCommentInput(e.target.value)}
            placeholder="Add a comment..."
            className="w-full bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
          />
          {commentInput.trim() ? (
            <button
              type="submit"
              className="text-pink-500 hover:text-pink-400 font-semibold text-xs shrink-0 pl-2"
            >
              Post
            </button>
          ) : (
            <div className="flex items-center gap-1.5 text-xs">
              {['❤️', '🙌', '🔥'].map((emoji) => (
                <button
                  type="button"
                  key={emoji}
                  onClick={() => onAddComment(post.id, emoji)}
                  className="hover:scale-125 transition-transform"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </form>
      </div>
    </article>
  );
};
