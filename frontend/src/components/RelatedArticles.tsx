import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Newspaper, Tag } from 'lucide-react';
import { getArticles } from '../api/articles';
import { useApp } from '../context/AppContext';
import type { Article } from '../types';

const CATEGORY_COLORS: Record<string, string> = {
  CPBL: 'bg-blue-600',
  NPB: 'bg-red-700',
  MLB: 'bg-blue-900',
  NBA: 'bg-orange-600',
  WBC: 'bg-indigo-700',
  其他: 'bg-gray-600',
};

interface Props {
  articleId: number;
  currentCategory: string;
}

export default function RelatedArticles({ articleId, currentCategory }: Props) {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const { setSelectedArticle } = useApp();

  useEffect(() => {
    setLoading(true);
    const fetchRelated = async () => {
      try {
        // 先抓同分類文章
        const sameCategory = await getArticles({ category: currentCategory, limit: 10 });
        const filtered = sameCategory.filter(a => a.id !== articleId);

        if (filtered.length >= 6) {
          setArticles(filtered.slice(0, 6));
        } else {
          // 不夠就補其他分類的最新文章
          const all = await getArticles({ limit: 10 });
          const existIds = new Set([articleId, ...filtered.map(a => a.id)]);
          const extra = all.filter(a => !existIds.has(a.id));
          setArticles([...filtered, ...extra].slice(0, 6));
        }
      } catch {}
      setLoading(false);
    };
    fetchRelated();
  }, [articleId, currentCategory]);

  const handleClick = (article: Article) => {
    setSelectedArticle(article);
    navigate(`/article/${article.slug}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <section className="mt-12 border-t border-gray-100 pt-10">
        <h2 className="text-xl font-black mb-6 flex items-center gap-2">
          <Newspaper className="w-5 h-5 text-red-600" />
          你可能會有興趣的其他新聞
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map(i => (
            <div key={i} className="animate-pulse rounded-2xl overflow-hidden border border-gray-100">
              <div className="h-40 bg-gray-100" />
              <div className="p-4 space-y-2">
                <div className="h-3 bg-gray-100 rounded w-16" />
                <div className="h-4 bg-gray-100 rounded w-full" />
                <div className="h-4 bg-gray-100 rounded w-3/4" />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (articles.length === 0) return null;

  return (
    <section className="mt-12 border-t border-gray-100 pt-10">
      <h2 className="text-xl font-black mb-6 flex items-center gap-2">
        <Newspaper className="w-5 h-5 text-red-600" />
        你可能會有興趣的其他新聞
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {articles.map(a => {
          const color = CATEGORY_COLORS[a.category] ?? 'bg-gray-600';
          const date = a.published_at
            ? new Date(a.published_at).toLocaleDateString('zh-TW', { month: 'short', day: 'numeric' })
            : '';
          return (
            <article
              key={a.id}
              onClick={() => handleClick(a)}
              className="group cursor-pointer rounded-2xl overflow-hidden border border-gray-100 hover:border-gray-200 hover:shadow-lg transition-all duration-300"
            >
              <div className="relative h-40 overflow-hidden bg-gray-100">
                {a.image_url ? (
                  <img
                    src={a.image_url}
                    alt={a.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-300">
                    <Newspaper className="w-10 h-10" />
                  </div>
                )}
                <span className={`absolute top-3 left-3 ${color} text-white text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1`}>
                  <Tag className="w-2.5 h-2.5" />
                  {a.category}
                </span>
              </div>
              <div className="p-4">
                <h3 className="text-sm font-black leading-snug line-clamp-2 group-hover:text-red-600 transition-colors">
                  {a.title}
                </h3>
                {date && (
                  <p className="text-xs text-gray-400 mt-2">{date}</p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
