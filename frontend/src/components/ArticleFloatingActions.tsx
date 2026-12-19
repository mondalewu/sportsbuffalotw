import { useState, useEffect } from 'react';
import { ThumbsUp, MessageCircle, Share2, Bookmark, ArrowUp } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getArticleLike, toggleArticleLike, getArticleBookmark, toggleArticleBookmark } from '../api/articles';

interface Props {
  articleId: number;
  commentCount: number;
  onScrollToComments: () => void;
}

export function useArticleActions(articleId: number) {
  const { currentUser, setAuthModal } = useApp();
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [saved, setSaved] = useState(false);
  const [showShare, setShowShare] = useState(false);

  useEffect(() => {
    getArticleLike(articleId).then(r => { setLiked(r.liked); setLikeCount(r.count); }).catch(() => {});
    getArticleBookmark(articleId).then(r => setSaved(r.bookmarked)).catch(() => {});
  }, [articleId]);

  const handleLike = async () => {
    if (!currentUser) { setAuthModal('login'); return; }
    try {
      const r = await toggleArticleLike(articleId);
      setLiked(r.liked);
      setLikeCount(r.count);
    } catch { alert('操作失敗，請稍後再試'); }
  };

  const handleSave = async () => {
    if (!currentUser) { setAuthModal('login'); return; }
    try {
      const r = await toggleArticleBookmark(articleId);
      setSaved(r.bookmarked);
    } catch { alert('操作失敗，請稍後再試'); }
  };

  const fallbackCopy = (text: string) => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try { await navigator.share({ url }); } catch {}
    } else if (navigator.clipboard) {
      try { await navigator.clipboard.writeText(url); } catch { fallbackCopy(url); }
      setShowShare(true);
      setTimeout(() => setShowShare(false), 2000);
    } else {
      fallbackCopy(url);
      setShowShare(true);
      setTimeout(() => setShowShare(false), 2000);
    }
  };

  return { liked, likeCount, saved, showShare, handleLike, handleSave, handleShare };
}

export default function ArticleFloatingActions({ articleId, commentCount, onScrollToComments }: Props) {
  const { liked, likeCount, saved, showShare, handleLike, handleSave, handleShare } = useArticleActions(articleId);
  const [showBackTop, setShowBackTop] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowBackTop(window.scrollY > 600);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <>
      {/* ── Desktop: 左側浮動按鈕 ── */}
      <div className="fixed left-4 top-1/2 -translate-y-1/2 z-40 hidden lg:flex flex-col items-center gap-3">
        <div className="bg-white rounded-full shadow-lg border border-gray-100 flex flex-col items-center py-3 px-1.5 gap-1">
          <button onClick={handleLike} className="group flex flex-col items-center gap-0.5 p-2 rounded-full hover:bg-red-50 transition" title="按讚">
            <ThumbsUp className={`w-5 h-5 transition ${liked ? 'text-red-600 fill-red-600' : 'text-gray-400 group-hover:text-red-500'}`} />
            {likeCount > 0 && <span className="text-[10px] font-bold text-red-600">{likeCount}</span>}
          </button>
          <button onClick={onScrollToComments} className="group flex flex-col items-center gap-0.5 p-2 rounded-full hover:bg-blue-50 transition" title="留言">
            <MessageCircle className="w-5 h-5 text-gray-400 group-hover:text-blue-500 transition" />
            {commentCount > 0 && <span className="text-[10px] font-bold text-gray-500">{commentCount}</span>}
          </button>
          <div className="relative">
            <button onClick={handleShare} className="group flex flex-col items-center p-2 rounded-full hover:bg-green-50 transition" title="分享">
              <Share2 className="w-5 h-5 text-gray-400 group-hover:text-green-500 transition" />
            </button>
            {showShare && (
              <div className="absolute left-12 top-1/2 -translate-y-1/2 bg-black text-white text-xs font-bold px-3 py-1.5 rounded-lg whitespace-nowrap shadow-lg">已複製連結</div>
            )}
          </div>
          <button onClick={handleSave} className="group flex flex-col items-center p-2 rounded-full hover:bg-yellow-50 transition" title={saved ? '取消收藏' : '收藏'}>
            <Bookmark className={`w-5 h-5 transition ${saved ? 'text-yellow-500 fill-yellow-500' : 'text-gray-400 group-hover:text-yellow-500'}`} />
          </button>
        </div>
        {showBackTop && (
          <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="bg-white rounded-full shadow-lg border border-gray-100 p-2.5 hover:bg-gray-50 transition" title="回到頂部">
            <ArrowUp className="w-5 h-5 text-gray-400" />
          </button>
        )}
      </div>

      {/* ── Mobile: 內嵌在留言區上方（由 ArticleDetail 放置） ── */}
      <div className="lg:hidden border-t border-b border-gray-100 bg-gray-50/50 rounded-xl my-6">
        <div className="flex items-center justify-around py-3 px-4">
          <button onClick={handleLike} className="flex items-center gap-1.5 py-1.5 px-3 rounded-full hover:bg-white transition">
            <ThumbsUp className={`w-5 h-5 transition ${liked ? 'text-red-600 fill-red-600' : 'text-gray-400'}`} />
            <span className={`text-xs font-bold ${liked ? 'text-red-600' : 'text-gray-500'}`}>
              {likeCount > 0 ? likeCount : '按讚'}
            </span>
          </button>
          <button onClick={onScrollToComments} className="flex items-center gap-1.5 py-1.5 px-3 rounded-full hover:bg-white transition">
            <MessageCircle className="w-5 h-5 text-gray-400" />
            <span className="text-xs font-bold text-gray-500">
              {commentCount > 0 ? commentCount : '留言'}
            </span>
          </button>
          <div className="relative">
            <button onClick={handleShare} className="flex items-center gap-1.5 py-1.5 px-3 rounded-full hover:bg-white transition">
              <Share2 className="w-5 h-5 text-gray-400" />
              <span className="text-xs font-bold text-gray-500">分享</span>
            </button>
            {showShare && (
              <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-black text-white text-[10px] font-bold px-2.5 py-1 rounded-lg whitespace-nowrap shadow-lg">已複製連結</div>
            )}
          </div>
          <button onClick={handleSave} className="flex items-center gap-1.5 py-1.5 px-3 rounded-full hover:bg-white transition">
            <Bookmark className={`w-5 h-5 transition ${saved ? 'text-yellow-500 fill-yellow-500' : 'text-gray-400'}`} />
            <span className={`text-xs font-bold ${saved ? 'text-yellow-600' : 'text-gray-500'}`}>
              {saved ? '已收藏' : '收藏'}
            </span>
          </button>
        </div>
      </div>
    </>
  );
}
