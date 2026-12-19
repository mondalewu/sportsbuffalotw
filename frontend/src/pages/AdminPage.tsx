import React, { useState, useEffect } from 'react';
import MDEditor from '@uiw/react-md-editor';
import VideoUploadTrimmer from '../components/VideoUploadTrimmer';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import ScraperStatusCard from '../components/ScraperStatusCard';
import { getArticles, createArticle, updateArticle, deleteArticle, fetchExternalNews, uploadArticleImages, deleteArticleImage, uploadCoverImage, getDrafts, publishDraft, getStoryCardsAdmin, createStoryCard, updateStoryCard, deleteStoryCard } from '../api/articles';
import type { StoryCard } from '../api/articles';
import { getGames, updateGame, addPlayByPlay } from '../api/games';
import { getAllPolls, createPoll, updatePoll, deletePoll, addPollOption, deletePollOption, getAdminAnalytics } from '../api/polls';
import type { Poll, AdminAnalytics } from '../api/polls';
import { getScraperStatus, triggerScraper, triggerNpbScraper, triggerPbpBackfill, importGames, triggerYahooFarmScraper, triggerYahooFarmScheduleScraper, backfillDocomoPitch, backfillYahooBatterStats, triggerBatchYahooBackfill, getBatchYahooBackfillStatus, cleanupSwappedDuplicates, triggerSanspoNpbScraper, scrapeSanspoGameDirect, triggerCombinedNpbScraper, scrapeCombinedGame, mergeNpbNamesForGame, getNpbGameIds } from '../api/scraper';
import type { NpbGameIdEntry } from '../api/scraper';
import type { BatchYahooBackfillStatus } from '../api/scraper';
import type { AllScraperStatus, ImportGameItem } from '../api/scraper';
import { getAds, createAd, updateAd } from '../api/ads';
import { rescrapeNpbDocomoGame } from '../api/npb';
import type { Article, ArticleImage, Game, AdPlacement } from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

export default function AdminPage() {
  const { currentUser, setAuthModal } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [adminTab, setAdminTab] = useState<'article' | 'game' | 'pbp' | 'poll' | 'analytics' | 'scraper' | 'ad' | 'stories' | 'videos' | 'athletes'>('article');

  // 支援 ?tab= URL 參數直接切換 tab
  useEffect(() => {
    const t = searchParams.get('tab');
    if (t && ['article','game','pbp','poll','analytics','scraper','ad','stories','videos','athletes'].includes(t)) {
      setAdminTab(t as typeof adminTab);
    }
  }, [searchParams]);

  // 初始載入文章（預設 tab 是 article）
  useEffect(() => { loadArticles(); }, []);

  // Stories
  interface StoryClipForm { id?: number; background_image_url: string; video_url: string; score: string; situation: string; key_play: string; ai_insight: string; duration_ms: number; clip_order: number; }
  interface StoryForm { id?: number; home_team: string; away_team: string; home_abbr: string; away_abbr: string; home_color: string; away_color: string; league: string; is_live: boolean; is_active: boolean; sort_order: number; clips: StoryClipForm[]; }
  const BLANK_CLIP: StoryClipForm = { background_image_url: '', video_url: '', score: '', situation: '', key_play: '', ai_insight: '', duration_ms: 6000, clip_order: 0 };
  const BLANK_STORY: StoryForm = { home_team: '', away_team: '', home_abbr: '', away_abbr: '', home_color: '#CC0000', away_color: '#002D72', league: 'CPBL', is_live: true, is_active: true, sort_order: 0, clips: [{ ...BLANK_CLIP }] };
  const [stories, setStories] = useState<StoryForm[]>([]);
  const [storiesLoading, setStoriesLoading] = useState(false);
  const [editingStory, setEditingStory] = useState<StoryForm | null>(null);
  const [showStoryForm, setShowStoryForm] = useState(false);
  // Video upload zone state
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadedVideos, setUploadedVideos] = useState<{ url: string; name: string; duration: number }[]>([]);
  const [videoDragOver, setVideoDragOver] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [adminMsg, setAdminMsg] = useState('');

  // Story Cards
  const [storyCards, setStoryCards] = useState<StoryCard[]>([]);
  const [storyCardsLoading, setStoryCardsLoading] = useState(false);
  const [showStoryCardForm, setShowStoryCardForm] = useState(false);
  const [editingCard, setEditingCard] = useState<Partial<StoryCard> | null>(null);
  const BLANK_CARD: Partial<StoryCard> = { title: '', image_url: '', video_url: '', category: '', link_url: '', duration_ms: 6000, sort_order: 0, published_at: '' };
  const [cardImgUploading, setCardImgUploading] = useState(false);
  const [cardVidUploading, setCardVidUploading] = useState(false);
  const [clipUploading, setClipUploading] = useState<Record<string, boolean>>({});

  // Article state
  const [articles, setArticles] = useState<Article[]>([]);
  const [drafts, setDrafts] = useState<Article[]>([]);
  const [articleSubTab, setArticleSubTab] = useState<'published' | 'draft'>('published');
  const [newArticle, setNewArticle] = useState({ title: '', category: 'CPBL', imageUrl: '', imagePosition: 'center', summary: '', content: '', igEmbedUrl: '', placement: 'default' as 'default' | 'hero' | 'featured' | 'pinned' });
  const [editingAdminArticle, setEditingAdminArticle] = useState<Article | null>(null);
  const [articleFilterCat, setArticleFilterCat] = useState('全部');
  const [expandedArticleId, setExpandedArticleId] = useState<number | null>(null);
  const [expandedContent, setExpandedContent] = useState('');
  const [isFetchingNews, setIsFetchingNews] = useState(false);
  const [articleImages, setArticleImages] = useState<ArticleImage[]>([]);
  const [imgUploading, setImgUploading] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [imgUrlInput, setImgUrlInput] = useState('');

  // AI 生成
  const [aiKeyPoints, setAiKeyPoints] = useState('');
  const [aiStyle, setAiStyle] = useState<'news' | 'feature' | 'recap'>('news');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [showAiPanel, setShowAiPanel] = useState(false);

  // Athletes state
  interface AthleteRow { id: number; name: string; country: string; event: string; pb: string; note: string; image_url: string; sort_order: number; is_active: boolean; }
  const [athletes, setAthletes] = useState<AthleteRow[]>([]);
  const [athleteForm, setAthleteForm] = useState({ name: '', country: 'TW 台灣', event: '', pb: '', note: '', image_url: '', sort_order: 0 });
  const [editingAthleteId, setEditingAthleteId] = useState<number | null>(null);
  const loadAthletes = () => fetch(`${API_BASE}/api/v1/athletes/all`, { credentials: 'include' })
    .then(r => r.ok ? r.json() : [])
    .then(data => setAthletes(Array.isArray(data) ? data : []))
    .catch(() => setAthletes([]));
  const [versions, setVersions] = useState<{id:number;title:string;summary:string;content:string;category:string;image_url:string;saved_at:string;saved_by_name:string}[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [previewVersion, setPreviewVersion] = useState<number | null>(null);

  // Game state
  const [adminGames, setAdminGames] = useState<Game[]>([]);
  const [adminGamesLoading, setAdminGamesLoading] = useState(false);
  const [selectedGameId, setSelectedGameId] = useState<number | null>(null);
  const [gameUpdate, setGameUpdate] = useState({ score_home: '', score_away: '', status: '', game_detail: '' });
  const [pbpForm, setPbpForm] = useState({
    inning: 1, is_top: true, batter_name: '', pitcher_name: '', situation: '', result_text: '', score_home: 0, score_away: 0
  });

  // Poll state
  const [adminPolls, setAdminPolls] = useState<Poll[]>([]);
  const [newPollForm, setNewPollForm] = useState({ question: '', category: 'general', ends_at: '', options: ['', ''] });
  const [editingPollId, setEditingPollId] = useState<number | null>(null);
  const [newOptionText, setNewOptionText] = useState('');

  // Analytics state
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  // Scraper state
  const [scraperStatus, setScraperStatus] = useState<AllScraperStatus | null>(null);
  const [scraperLoading, setScraperLoading] = useState(false);
  const [scraperMsg, setScraperMsg] = useState('');
  const [scraperLogs, setScraperLogs] = useState<Array<{ time: string; msg: string; type: 'success' | 'error' | 'warn' }>>([]);
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [importJson, setImportJson] = useState('');
  const [importLoading, setImportLoading] = useState(false);
  const [showBackfillDocomo, setShowBackfillDocomo] = useState(false);
  const [backfillDocomoForm, setBackfillDocomoForm] = useState({ docomoGameId: '', dbGameId: '' });
  const [backfillDocomoLoading, setBackfillDocomoLoading] = useState(false);
  const [showBackfillYahoo, setShowBackfillYahoo] = useState(false);
  const [backfillYahooForm, setBackfillYahooForm] = useState({ yahooGameId: '', dbGameId: '' });
  const [backfillYahooLoading, setBackfillYahooLoading] = useState(false);
  const [batchYahooLoading, setBatchYahooLoading] = useState(false);
  const [batchYahooStatus, setBatchYahooStatus] = useState<BatchYahooBackfillStatus | null>(null);
  const [gameSearchQuery, setGameSearchQuery] = useState('');
  const [gameSearchResults, setGameSearchResults] = useState<Array<{ id: number; team_home: string; team_away: string; game_date: string; yahoo_game_id: string | null }>>([]);
  const [showNpbDocomo, setShowNpbDocomo] = useState(false);
  const [npbDocomoForm, setNpbDocomoForm] = useState({ docomoGameId: '', dbGameId: '', isFinal: false });
  const [npbDocomoLoading, setNpbDocomoLoading] = useState(false);

  // Ad state
  const [ads, setAds] = useState<AdPlacement[]>([]);
  const [adForm, setAdForm] = useState({ name: '', type: 'CPD' as 'CPD' | 'CPM', position: 'sidebar', image_url: '', link_url: '', client_name: '', ad_code: '', start_date: '', end_date: '' });
  const [editingAdId, setEditingAdId] = useState<number | null>(null);

  const loadAds = () => getAds().then(setAds).catch(() => {});

  const loadStories = () => {
    setStoriesLoading(true);
    const token = localStorage.getItem('authToken');
    fetch(`${API_BASE}/api/v1/stories/admin`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(r => r.json()).then(d => setStories(Array.isArray(d) ? d : [])).catch(() => {}).finally(() => setStoriesLoading(false));
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const saveStory = async (form: any) => {
    const token = localStorage.getItem('authToken');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    try {
      let storyId = form.id;
      if (storyId) {
        await fetch(`${API_BASE}/api/v1/stories/${storyId}`, { method: 'PUT', headers, credentials: 'include', body: JSON.stringify(form) });
      } else {
        const r = await fetch(`${API_BASE}/api/v1/stories`, { method: 'POST', headers, credentials: 'include', body: JSON.stringify(form) });
        storyId = (await r.json()).id;
      }
      if (!storyId) throw new Error('無法取得 ID');
      const existing = (stories.find((s: StoryForm) => s.id === storyId)?.clips ?? []) as StoryClipForm[];
      for (const c of existing) {
        if (c.id) await fetch(`${API_BASE}/api/v1/stories/${storyId}/clips/${c.id}`, { method: 'DELETE', headers, credentials: 'include' });
      }
      for (let i = 0; i < form.clips.length; i++) {
        const c = form.clips[i];
        if (!c.background_image_url?.trim() && !c.video_url?.trim()) continue;
        await fetch(`${API_BASE}/api/v1/stories/${storyId}/clips`, { method: 'POST', headers, credentials: 'include', body: JSON.stringify({ ...c, clip_order: i }) });
      }
      showMsg('✅ Story 已儲存'); setShowStoryForm(false); setEditingStory(null); loadStories();
    } catch { showMsg('❌ 儲存失敗'); }
  };

  const deleteStory = async (id: number) => {
    if (!confirm('確定刪除此限時動態？')) return;
    const token = localStorage.getItem('authToken');
    await fetch(`${API_BASE}/api/v1/stories/${id}`, {
      method: 'DELETE', credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    showMsg('✅ 已刪除'); loadStories();
  };

  // Story Cards CRUD
  const loadStoryCards = () => {
    setStoryCardsLoading(true);
    getStoryCardsAdmin().then(setStoryCards).catch(() => {}).finally(() => setStoryCardsLoading(false));
  };
  const saveStoryCard = async (form: Partial<StoryCard>) => {
    try {
      if (form.id) { await updateStoryCard(form.id, form); }
      else { await createStoryCard(form); }
      showMsg('✅ 精華卡片已儲存');
      setShowStoryCardForm(false); setEditingCard(null); loadStoryCards();
    } catch { showMsg('❌ 儲存失敗'); }
  };
  const removeStoryCard = async (id: number) => {
    if (!confirm('確定刪除此精華卡片？')) return;
    try { await deleteStoryCard(id); showMsg('✅ 已刪除'); loadStoryCards(); } catch { showMsg('❌ 刪除失敗'); }
  };
  const toggleStoryCardActive = async (card: StoryCard) => {
    try { await updateStoryCard(card.id, { is_active: !card.is_active }); loadStoryCards(); } catch {}
  };

  const uploadVideo = async (file: File) => {
    if (!file) return;
    setUploadingVideo(true);
    try {
      const token = localStorage.getItem('authToken');
      const authHeader = token ? { Authorization: `Bearer ${token}` } : {} as Record<string, string>;

      // 取得 Cloudinary 直傳簽名
      const signRes = await fetch(`${API_BASE}/api/v1/stories/sign-upload`, {
        credentials: 'include', headers: authHeader,
      });

      if (signRes.ok) {
        // 直傳 Cloudinary（繞過 Railway 大小限制）
        const signData = await signRes.json();
        const { timestamp, signature, folder, cloud_name, api_key } = signData;
        const fd = new FormData();
        fd.append('file', file);
        fd.append('timestamp', String(timestamp));
        fd.append('signature', signature);
        fd.append('folder', folder);
        fd.append('api_key', api_key);
        // resource_type 在 URL 裡，不放 form data（否則導致簽名驗證失敗）
        const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${cloud_name}/video/upload`, {
          method: 'POST', body: fd,
        });
        if (!uploadRes.ok) {
          const errData = await uploadRes.json().catch(() => ({}));
          throw new Error(`Cloudinary 上傳失敗 ${uploadRes.status}: ${JSON.stringify(errData)}`);
        }
        const data = await uploadRes.json();
        const duration = data.duration ?? 0;
        setUploadedVideos(prev => [{ url: data.secure_url, name: file.name, duration }, ...prev]);
        showMsg('✅ 影片上傳成功');
      } else {
        throw new Error(`sign-upload 失敗 (${signRes.status})，請重新登入後再試`);
      }
    } catch (e: unknown) {
      showMsg(`❌ 影片上傳失敗：${e instanceof Error ? e.message : '請稍後再試'}`);
    } finally {
      setUploadingVideo(false);
    }
  };

  const copyUrl = (url: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        setCopiedUrl(url);
        setTimeout(() => setCopiedUrl(null), 2000);
      }).catch(() => fallbackCopy(url));
    } else {
      fallbackCopy(url);
    }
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
    setCopiedUrl(text);
    setTimeout(() => setCopiedUrl(null), 2000);
  };

  const showMsg = (msg: string) => { setAdminMsg(msg); setTimeout(() => setAdminMsg(''), 3000); };

  const loadArticles = () => {
    getArticles({ limit: 50 }).then(setArticles).catch(() => {});
    getDrafts().then(setDrafts).catch(() => {});
  };

  const loadAdminGames = () => {
    setAdminGamesLoading(true);
    getGames({ league: 'CPBL' }).then(data => {
      setAdminGames(data.slice(0, 50));
      setAdminGamesLoading(false);
    }).catch(() => setAdminGamesLoading(false));
  };

  const addLog = (msg: string, type: 'success' | 'error' | 'warn' = 'success') => {
    const time = new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    setScraperLogs(prev => [{ time, msg, type }, ...prev].slice(0, 60));
  };

  const authFetch = (url: string, opts: RequestInit = {}) => {
    const token = localStorage.getItem('authToken');
    return fetch(url, {
      credentials: 'include',
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers as Record<string, string> ?? {}),
      },
    });
  };

  const handleTabChange = (tab: typeof adminTab) => {
    setAdminTab(tab);
    setAdminMsg('');
    if (tab === 'article') loadArticles();
    if (tab === 'game' || tab === 'pbp') loadAdminGames();
    if (tab === 'poll') getAllPolls().then(setAdminPolls).catch(() => {});
    if (tab === 'analytics') { setAnalyticsLoading(true); getAdminAnalytics().then(setAnalytics).finally(() => setAnalyticsLoading(false)); }
    if (tab === 'scraper') { setScraperLoading(true); getScraperStatus().then(setScraperStatus).finally(() => setScraperLoading(false)); }
    if (tab === 'athletes') loadAthletes();
    if (tab === 'ad') loadAds();
    if (tab === 'stories') { loadStories(); loadStoryCards(); }
  };

  const handleAiGenerate = async () => {
    if (!newArticle.title) { showMsg('❌ 請先填寫文章標題'); return; }
    setAiGenerating(true);
    try {
      const token = localStorage.getItem('authToken');
      const res = await fetch(`${API_BASE}/api/v1/ai/generate-article`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ title: newArticle.title, category: newArticle.category, key_points: aiKeyPoints, style: aiStyle }),
      });
      const data = await res.json();
      if (!res.ok) { showMsg(`❌ ${data.message ?? 'AI 生成失敗'}`); return; }
      setNewArticle(f => ({ ...f, content: data.content, summary: data.summary || f.summary }));
      setShowAiPanel(false);
      showMsg('🤖 AI 已生成文章草稿，請確認後再發布');
    } catch {
      showMsg('❌ AI 生成失敗，請稍後再試');
    } finally {
      setAiGenerating(false);
    }
  };

  const handlePublishNews = async (e: React.FormEvent, asDraft = false) => {
    e.preventDefault();
    try {
      if (editingAdminArticle) {
        await updateArticle(editingAdminArticle.id, {
          title: newArticle.title, category: newArticle.category,
          summary: newArticle.summary, content: newArticle.content, image_url: newArticle.imageUrl,
          image_position: newArticle.imagePosition,
          ig_embed_url: newArticle.igEmbedUrl || null,
          placement: newArticle.placement,
        });
        setEditingAdminArticle(null);
        showMsg('✅ 文章已更新');
      } else {
        await createArticle({
          title: newArticle.title, category: newArticle.category,
          summary: newArticle.summary, content: newArticle.content, image_url: newArticle.imageUrl,
          image_position: newArticle.imagePosition,
          ig_embed_url: newArticle.igEmbedUrl || null,
          placement: newArticle.placement,
          status: asDraft ? 'draft' : 'published',
        });
        showMsg(asDraft ? '📝 草稿已儲存' : '✅ 文章已發布');
      }
      setNewArticle({ title: '', category: 'CPBL', imageUrl: '', imagePosition: 'center', summary: '', content: '', igEmbedUrl: '', placement: 'default' });
      loadArticles();
      if (asDraft) setArticleSubTab('draft');
    } catch {
      showMsg('❌ 操作失敗，請確認登入狀態');
    }
  };

  const handleGameUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGameId) return;
    try {
      const payload: Record<string, unknown> = {};
      if (gameUpdate.score_home !== '') payload.score_home = Number(gameUpdate.score_home);
      if (gameUpdate.score_away !== '') payload.score_away = Number(gameUpdate.score_away);
      if (gameUpdate.status !== '') payload.status = gameUpdate.status;
      if (gameUpdate.game_detail !== '') payload.game_detail = gameUpdate.game_detail;
      await updateGame(selectedGameId, payload);
      showMsg('✅ 比賽資料已更新');
      loadAdminGames();
    } catch {
      showMsg('❌ 更新失敗，請確認登入狀態');
    }
  };

  const handleAddPbp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGameId) return;
    try {
      await addPlayByPlay(selectedGameId, {
        inning: pbpForm.inning, is_top: pbpForm.is_top,
        batter_name: pbpForm.batter_name || undefined,
        pitcher_name: pbpForm.pitcher_name || undefined,
        situation: pbpForm.situation || undefined,
        result_text: pbpForm.result_text,
        score_home: pbpForm.score_home, score_away: pbpForm.score_away,
      });
      showMsg('✅ 速報事件已新增');
      setPbpForm(f => ({ ...f, result_text: '', situation: '' }));
    } catch {
      showMsg('❌ 新增失敗，請確認登入狀態');
    }
  };

  const handleFetchExternalNews = async () => {
    setIsFetchingNews(true);
    try {
      await fetchExternalNews();
      loadArticles();
      showMsg('✅ 外部新聞已拉取');
    } catch {
      showMsg('❌ 拉取失敗');
    } finally {
      setIsFetchingNews(false);
    }
  };

  if (!currentUser) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-8">
        <button onClick={() => navigate('/')} className="mb-8 flex items-center text-gray-400 hover:text-black font-black transition">
          <ArrowLeft className="w-5 h-5 mr-2" /> 返回首頁
        </button>
        <div className="bg-yellow-50 border border-yellow-200 p-8 rounded-3xl text-center">
          <p className="font-black text-lg mb-4">請先登入才能使用後台功能</p>
          <button onClick={() => setAuthModal('login')} className="bg-red-600 text-white px-8 py-3 rounded-full font-black hover:bg-red-700 transition">立即登入</button>
        </div>
      </main>
    );
  }

  if (currentUser.role === 'member') {
    return (
      <main className="max-w-4xl mx-auto px-4 py-8">
        <button onClick={() => navigate('/')} className="mb-8 flex items-center text-gray-400 hover:text-black font-black transition">
          <ArrowLeft className="w-5 h-5 mr-2" /> 返回首頁
        </button>
        <div className="bg-red-50 border border-red-200 p-8 rounded-3xl text-center">
          <p className="font-black text-lg text-red-600">您的帳號沒有編輯權限</p>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-4xl mx-auto px-4 py-8">
      <button onClick={() => navigate('/')} className="mb-8 flex items-center text-gray-400 hover:text-black font-black transition">
        <ArrowLeft className="w-5 h-5 mr-2" /> 返回首頁
      </button>
      <h1 className="text-4xl font-black italic mb-8">後台管理 <span className="text-red-600">CMS</span></h1>

      <div className="space-y-6">
        {/* Tab bar */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['article',   '📰 文章管理'],
              ['game',      '⚾ 比賽管理'],
              ['pbp',       '📡 文本速報'],
              ['poll',      '🗳️ 投票管理'],
              ['analytics', '📊 數據分析'],
              ['scraper',   '🤖 爬蟲控制'],
              ['ad',        '📢 廣告管理'],
              ['stories',   '🎬 限時動態'],
              ['videos',    '▶️ 影片管理'],
              ['athletes',  '🏃 選手管理'],
            ] as [typeof adminTab, string][]
          ).map(([tab, label]) => (
            <button key={tab} onClick={() => handleTabChange(tab)}
              className={`px-5 py-2 rounded-xl font-black text-sm border transition-all ${adminTab === tab ? 'bg-gray-800 text-white border-gray-800' : 'bg-white text-gray-500 border-gray-200 hover:border-gray-400'}`}>
              {label}
            </button>
          ))}
        </div>

        {adminMsg && (
          <div className={`px-4 py-3 rounded-xl font-bold text-sm ${adminMsg.startsWith('✅') ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
            {adminMsg}
          </div>
        )}

        {/* === 文章管理 === */}
        {adminTab === 'article' && (
          <div className="space-y-6">
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-black">{editingAdminArticle ? '✏️ 編輯文章' : '發布新文章'}</h2>
                <div className="flex items-center gap-3">
                  {editingAdminArticle && (
                    <button onClick={() => { setEditingAdminArticle(null); setNewArticle({ title: '', category: 'CPBL', imageUrl: '', imagePosition: 'center', summary: '', content: '', igEmbedUrl: '', placement: 'default' }); setArticleImages([]); }}
                      className="text-sm font-bold text-gray-400 hover:text-red-600 transition">✕ 取消編輯</button>
                  )}
                  {!editingAdminArticle && (
                    <button onClick={handleFetchExternalNews} disabled={isFetchingNews} className="flex items-center gap-2 text-sm font-bold text-gray-500 hover:text-red-600 transition border border-gray-200 px-4 py-2 rounded-xl">
                      <RefreshCw className={`w-4 h-4 ${isFetchingNews ? 'animate-spin' : ''}`} />
                      {isFetchingNews ? '拉取中...' : '從外部拉取新聞'}
                    </button>
                  )}
                </div>
              </div>
              {/* AI 輔助生成面板 */}
              {!editingAdminArticle && (
                <div className="mb-4">
                  <button type="button" onClick={() => setShowAiPanel(p => !p)}
                    className="flex items-center gap-2 text-sm font-bold text-purple-600 hover:text-purple-800 border border-purple-200 bg-purple-50 px-4 py-2 rounded-xl transition">
                    🤖 {showAiPanel ? '收起 AI 輔助' : 'AI 輔助生成文章'}
                  </button>
                  {showAiPanel && (
                    <div className="mt-3 p-5 border border-purple-200 rounded-2xl bg-purple-50 space-y-3">
                      <p className="text-xs text-purple-500 font-medium">填寫標題 + 重點後，AI 自動生成完整文章草稿，你再審閱後發布</p>
                      <div className="flex flex-wrap gap-2 items-center">
                        <span className="text-xs font-bold text-gray-600">風格：</span>
                        {(['news', 'feature', 'recap'] as const).map(s => (
                          <button key={s} type="button" onClick={() => setAiStyle(s)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${aiStyle === s ? 'bg-purple-600 text-white' : 'bg-white border border-gray-200 text-gray-600'}`}>
                            {s === 'news' ? '📰 新聞報導' : s === 'feature' ? '📊 深度報導' : '🏆 賽後報導'}
                          </button>
                        ))}
                      </div>
                      <textarea rows={4} placeholder={'撰寫重點（選填）\n例如：\n• 林昀儒奪得 WTT 大滿貫銀牌\n• 決賽對手為中國選手樊振東\n• 這是他今年第 3 面獎牌'}
                        value={aiKeyPoints} onChange={e => setAiKeyPoints(e.target.value)}
                        className="w-full border border-purple-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-400 bg-white resize-none" />
                      <button type="button" onClick={handleAiGenerate} disabled={aiGenerating}
                        className="w-full py-3 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-xl font-bold text-sm transition flex items-center justify-center gap-2">
                        {aiGenerating ? <><span className="animate-spin inline-block">⟳</span> AI 生成中…</> : '🤖 一鍵生成文章'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handlePublishNews} className="space-y-4">
                <input type="text" placeholder="文章標題" value={newArticle.title} required
                  onChange={e => setNewArticle(f => ({ ...f, title: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                <div className="grid grid-cols-3 gap-4">
                  <select value={newArticle.category} onChange={e => setNewArticle(f => ({ ...f, category: e.target.value }))}
                    className="border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400">
                    {['CPBL', 'NPB', 'WBC', 'MLB', 'NBA', '田徑', '三級棒球', '足球', '籃球', '桌球', '其他'].map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <select value={newArticle.placement} onChange={e => setNewArticle(f => ({ ...f, placement: e.target.value as any }))}
                    className="border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400">
                    <option value="default">📄 一般位置</option>
                    <option value="hero">🖼️ 首頁大圖 Hero</option>
                    <option value="featured">⭐ 精選區塊</option>
                    <option value="pinned">📌 置頂</option>
                  </select>
                  <div className="flex gap-2">
                    <input type="text" placeholder="封面圖 URL（選填）" value={newArticle.imageUrl}
                      onChange={e => setNewArticle(f => ({ ...f, imageUrl: e.target.value }))}
                      className="flex-1 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                    <label className={`flex items-center gap-1.5 px-4 py-3 rounded-xl border-2 border-dashed cursor-pointer text-sm font-bold transition whitespace-nowrap
                      ${coverUploading ? 'border-gray-200 text-gray-300' : 'border-gray-300 text-gray-500 hover:border-red-400 hover:text-red-500'}`}>
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
                      {coverUploading ? '上傳中...' : '上傳圖片'}
                      <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" className="hidden" disabled={coverUploading}
                        onChange={async e => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setCoverUploading(true);
                          try {
                            const url = await uploadCoverImage(file);
                            setNewArticle(f => ({ ...f, imageUrl: url }));
                            showMsg('✅ 封面圖上傳成功');
                          } catch { showMsg('❌ 封面圖上傳失敗'); }
                          finally { setCoverUploading(false); e.target.value = ''; }
                        }} />
                    </label>
                  </div>
                </div>
                {newArticle.imageUrl && (
                  <div className="space-y-2">
                    <div className="relative w-full h-40 rounded-xl overflow-hidden bg-gray-100">
                      <img src={newArticle.imageUrl} alt="預覽"
                        className="w-full h-full object-cover"
                        style={{ objectPosition: newArticle.imagePosition }}
                        referrerPolicy="no-referrer"
                        onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-gray-500 whitespace-nowrap">縮圖焦點</span>
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          ['left top','↖'],['center top','↑'],['right top','↗'],
                          ['left center','←'],['center','●'],['right center','→'],
                          ['left bottom','↙'],['center bottom','↓'],['right bottom','↘'],
                        ].map(([pos, label]) => (
                          <button key={pos} type="button"
                            onClick={() => setNewArticle(f => ({ ...f, imagePosition: pos }))}
                            className={`w-7 h-7 rounded text-sm flex items-center justify-center transition font-bold
                              ${newArticle.imagePosition === pos
                                ? 'bg-red-600 text-white'
                                : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                <textarea placeholder="文章摘要" value={newArticle.summary} rows={2}
                  onChange={e => setNewArticle(f => ({ ...f, summary: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400 resize-none" />
                <div className="space-y-2">
                  <div className="flex gap-2 items-center">
                    <input type="url" placeholder="Instagram 貼文或個人檔案 URL（選填）" value={newArticle.igEmbedUrl}
                      onChange={e => setNewArticle(f => ({ ...f, igEmbedUrl: e.target.value }))}
                      className="flex-1 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-pink-400" />
                    {newArticle.igEmbedUrl && (
                      <button type="button"
                        onClick={() => setNewArticle(f => ({ ...f, igEmbedUrl: '' }))}
                        className="px-3 py-3 text-xs font-bold text-gray-400 hover:text-red-500 border border-gray-200 rounded-xl transition">
                        ✕ 清除
                      </button>
                    )}
                  </div>
                  {/* IG 嵌入預覽 */}
                  {newArticle.igEmbedUrl && (() => {
                    const url = newArticle.igEmbedUrl;
                    const isPost = /instagram\.com\/(p|reel|tv)\//.test(url);
                    const cleanUrl = url.split('?')[0].replace(/\/$/, '') + '/';
                    if (isPost) return (
                      <div className="border border-pink-200 rounded-xl p-3 bg-pink-50">
                        <p className="text-[10px] font-black text-pink-500 mb-2">📸 IG 貼文預覽（儲存文章後完整載入）</p>
                        <div className="text-xs text-gray-500 font-mono break-all bg-white rounded-lg p-2 border border-pink-100">
                          {cleanUrl}
                        </div>
                        <a href={cleanUrl} target="_blank" rel="noopener noreferrer"
                          className="inline-block mt-2 text-xs font-bold text-pink-600 hover:underline">
                          → 在 Instagram 開啟確認 ↗
                        </a>
                      </div>
                    );
                    const profileMatch = url.match(/instagram\.com\/([^/?#]+)/);
                    if (profileMatch) return (
                      <div className="border border-pink-200 rounded-xl p-3 bg-pink-50">
                        <p className="text-[10px] font-black text-pink-500 mb-1">👤 IG 個人檔案</p>
                        <p className="text-sm font-bold text-gray-700">@{profileMatch[1]}</p>
                        <a href={url} target="_blank" rel="noopener noreferrer"
                          className="inline-block mt-1 text-xs font-bold text-pink-600 hover:underline">
                          → 在 Instagram 開啟確認 ↗
                        </a>
                      </div>
                    );
                    return (
                      <p className="text-xs text-red-500 font-bold">⚠ 無法識別此 Instagram 網址，請確認格式正確</p>
                    );
                  })()}
                </div>
                <div data-color-mode="light">
                  <MDEditor
                    value={newArticle.content}
                    onChange={v => setNewArticle(f => ({ ...f, content: v ?? '' }))}
                    height={400}
                    preview="live"
                  />
                </div>
                <div className="flex gap-3">
                  {!editingAdminArticle && (
                    <button type="button"
                      onClick={e => handlePublishNews(e as unknown as React.FormEvent, true)}
                      className="flex-1 py-3 rounded-xl font-black transition bg-gray-100 hover:bg-gray-200 text-gray-700 border border-gray-200">
                      📝 暫存草稿
                    </button>
                  )}
                  <button type="submit" className={`flex-1 py-3 rounded-xl font-black transition ${editingAdminArticle ? 'bg-blue-600 hover:bg-blue-700 text-white' : 'bg-red-600 hover:bg-red-700 text-white'}`}>
                    {editingAdminArticle ? '儲存更新' : '🚀 發布文章'}
                  </button>
                </div>
              </form>

              {/* ─── 多圖管理（僅編輯現有文章時顯示）─────────────── */}
              {editingAdminArticle && (
                <div className="mt-6 pt-6 border-t border-gray-100">
                  <h3 className="font-black text-gray-700 mb-3">相關圖片管理</h3>

                  {/* 已上傳圖片 + 內文中的圖片（去重合併）*/}
                  {(() => {
                    // 從內文 Markdown 解析圖片 URL
                    const contentUrls = [...(newArticle.content.matchAll(/!\[.*?\]\((https?:\/\/[^)]+)\)/g))]
                      .map(m => m[1]);
                    const uploadedUrls = new Set(articleImages.map(i => i.image_url));
                    // 內文圖片中未出現在已上傳列表的
                    const contentOnlyUrls = contentUrls.filter(u => !uploadedUrls.has(u));
                    const totalCount = articleImages.length + contentOnlyUrls.length;

                    if (totalCount === 0) return null;
                    return (
                      <div className="grid grid-cols-3 gap-2 mb-4">
                        {/* 已上傳圖片（可刪除）*/}
                        {articleImages.map(img => (
                          <div key={img.id} className="relative group aspect-video bg-gray-100 rounded-xl overflow-hidden">
                            <img src={img.image_url} alt={img.caption || ''} className="w-full h-full object-cover" />
                            <div className="absolute bottom-0 left-0 right-0 bg-black/40 text-white text-[9px] font-bold px-1 py-0.5 text-center opacity-0 group-hover:opacity-100 transition">相關圖片</div>
                            <button
                              onClick={async () => {
                                if (!confirm('刪除此圖片？')) return;
                                try {
                                  await deleteArticleImage(editingAdminArticle.id, img.id);
                                  setArticleImages(prev => prev.filter(i => i.id !== img.id));
                                  showMsg('✅ 圖片已刪除');
                                } catch { showMsg('❌ 刪除失敗'); }
                              }}
                              className="absolute top-1 right-1 bg-red-600/80 hover:bg-red-700 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition"
                            >
                              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M18 6L6 18M6 6l12 12"/></svg>
                            </button>
                          </div>
                        ))}
                        {/* 內文圖片（僅顯示，標示來源）*/}
                        {contentOnlyUrls.map((url, i) => (
                          <div key={`content-${i}`} className="relative group aspect-video bg-gray-100 rounded-xl overflow-hidden">
                            <img src={url} alt="" className="w-full h-full object-cover" />
                            <div className="absolute bottom-0 left-0 right-0 bg-blue-600/70 text-white text-[9px] font-bold px-1 py-0.5 text-center">來自內文</div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                  {/* 貼入圖片網址（多張）*/}
                  <div className="mb-3">
                    <p className="text-xs font-black text-gray-400 mb-1">貼入圖片網址（每行一張，可多行）</p>
                    <textarea
                      value={imgUrlInput}
                      onChange={e => setImgUrlInput(e.target.value)}
                      placeholder={'https://example.com/photo1.jpg\nhttps://example.com/photo2.jpg'}
                      rows={3}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-red-400 resize-none"
                    />
                    <button
                      type="button"
                      disabled={!imgUrlInput.trim()}
                      onClick={async () => {
                        const urls = imgUrlInput.split('\n').map(u => u.trim()).filter(u => u.startsWith('http'));
                        if (!urls.length) { showMsg('❌ 請輸入有效的圖片網址'); return; }
                        try {
                          const added: ArticleImage[] = [];
                          for (const url of urls) {
                            const res = await fetch(`${API_BASE}/api/v1/articles/${editingAdminArticle.id}/images`, {
                              method: 'POST', credentials: 'include',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ image_url: url }),
                            });
                            if (res.ok) added.push(await res.json());
                          }
                          setArticleImages(prev => [...prev, ...added]);
                          setImgUrlInput('');
                          showMsg(`✅ 新增 ${added.length} 張圖片`);
                        } catch { showMsg('❌ 新增失敗'); }
                      }}
                      className="mt-2 px-4 py-2 rounded-xl text-xs font-black bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 transition"
                    >
                      新增網址圖片
                    </button>
                  </div>

                  {/* 上傳按鈕 */}
                  <label className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl border-2 border-dashed cursor-pointer transition
                    ${imgUploading ? 'border-gray-200 text-gray-300' : 'border-gray-300 text-gray-500 hover:border-red-400 hover:text-red-500'}`}>
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
                    <span className="text-sm font-bold">{imgUploading ? '上傳中...' : '選擇圖片上傳（最多 10 張）'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={imgUploading}
                      className="hidden"
                      onChange={async e => {
                        const files = Array.from(e.target.files ?? []);
                        if (!files.length) return;
                        setImgUploading(true);
                        try {
                          const newImgs = await uploadArticleImages(editingAdminArticle.id, files);
                          setArticleImages(prev => [...prev, ...newImgs]);
                          showMsg(`✅ 上傳 ${newImgs.length} 張圖片成功`);
                        } catch { showMsg('❌ 圖片上傳失敗'); }
                        finally { setImgUploading(false); e.target.value = ''; }
                      }}
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <button onClick={() => setArticleSubTab('published')}
                    className={`px-4 py-2 rounded-xl font-black text-sm border transition ${articleSubTab === 'published' ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-500 border-gray-200 hover:border-gray-400'}`}>
                    已發布 ({articles.length})
                  </button>
                  <button onClick={() => setArticleSubTab('draft')}
                    className={`px-4 py-2 rounded-xl font-black text-sm border transition ${articleSubTab === 'draft' ? 'bg-yellow-500 text-white border-yellow-500' : 'bg-white text-gray-500 border-gray-200 hover:border-yellow-400'}`}>
                    草稿 {drafts.length > 0 && <span className="ml-1 bg-yellow-400 text-black text-[10px] px-1.5 py-0.5 rounded-full">{drafts.length}</span>}
                  </button>
                </div>
                <button onClick={loadArticles} className="text-sm font-bold text-gray-400 hover:text-red-600 transition">↻ 重新整理</button>
              </div>

              {/* 草稿列表 */}
              {articleSubTab === 'draft' && (
                <div className="space-y-3">
                  {drafts.length === 0 && (
                    <div className="text-center py-10 text-gray-400">
                      <p className="text-4xl mb-2">📝</p>
                      <p className="font-bold">目前沒有草稿</p>
                      <p className="text-sm mt-1">撰寫文章時點「暫存草稿」即可保存</p>
                    </div>
                  )}
                  {drafts.map(a => (
                    <div key={a.id} className="rounded-xl border border-yellow-200 bg-yellow-50 p-4 flex gap-3 items-start">
                      {a.image_url && (
                        <img src={a.image_url} alt="" className="w-14 h-14 object-cover rounded-lg shrink-0" referrerPolicy="no-referrer"
                          onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[10px] font-black bg-yellow-300 text-yellow-800 px-2 py-0.5 rounded">草稿</span>
                          <span className="text-[10px] font-black bg-gray-200 px-2 py-0.5 rounded shrink-0">{a.category}</span>
                          <span className="text-[10px] text-gray-400">{a.published_at?.split('T')[0]}</span>
                        </div>
                        <p className="font-bold text-sm text-gray-800 truncate">{a.title}</p>
                        {a.summary && <p className="text-xs text-gray-500 truncate mt-0.5">{a.summary}</p>}
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
                        <button onClick={async () => {
                          setEditingAdminArticle(a);
                          setNewArticle({ title: a.title, category: a.category, imageUrl: a.image_url || '', imagePosition: a.image_position || 'center', summary: a.summary || '', content: a.content || '', igEmbedUrl: (a as any).ig_embed_url || '', placement: a.placement || 'default' });
                          setArticleSubTab('published');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }} className="text-xs font-bold px-3 py-1 rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50 transition">✏️ 編輯</button>
                        <button onClick={async () => {
                          if (!confirm(`確定發布「${a.title}」？`)) return;
                          try {
                            await publishDraft(a.id);
                            showMsg('✅ 文章已發布');
                            loadArticles();
                            setArticleSubTab('published');
                          } catch { showMsg('❌ 發布失敗'); }
                        }} className="text-xs font-bold px-3 py-1 rounded-lg border border-green-300 text-green-700 hover:bg-green-50 transition">🚀 發布</button>
                        <button onClick={async () => {
                          if (!confirm('確定刪除此草稿？')) return;
                          try { await deleteArticle(a.id); showMsg('✅ 草稿已刪除'); loadArticles(); }
                          catch { showMsg('❌ 刪除失敗'); }
                        }} className="text-xs font-bold px-3 py-1 rounded-lg border border-red-200 text-red-500 hover:bg-red-50 transition">🗑 刪除</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 已發布文章列表 */}
              {articleSubTab === 'published' && <>
              <div className="flex flex-wrap gap-2 mb-4">
                {['全部', 'CPBL', 'NPB', 'WBC', 'MLB', 'NBA', '田徑', '三級棒球', '足球', '籃球', '桌球', '其他'].map(cat => (
                  <button key={cat} onClick={() => setArticleFilterCat(cat)}
                    className={`text-xs font-black px-3 py-1.5 rounded-full border transition ${articleFilterCat === cat ? 'bg-red-600 text-white border-red-600' : 'bg-gray-50 text-gray-500 border-gray-200 hover:border-red-300 hover:text-red-600'}`}>
                    {cat}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                {articles.filter(a => articleFilterCat === '全部' || a.category === articleFilterCat).map(a => (
                  <div key={a.id} className="rounded-xl border border-gray-100 overflow-hidden">
                    <div className="flex gap-3 p-3 bg-gray-50 hover:bg-gray-100 transition cursor-pointer"
                      onClick={() => {
                        if (expandedArticleId === a.id) { setExpandedArticleId(null); }
                        else { setExpandedArticleId(a.id); setExpandedContent(a.content || ''); }
                      }}>
                      {a.image_url ? (
                        <img src={a.image_url} alt={a.title} className="w-16 h-16 object-cover rounded-lg shrink-0" referrerPolicy="no-referrer"
                          onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                      ) : (
                        <div className="w-16 h-16 bg-gray-200 rounded-lg shrink-0 flex items-center justify-center text-gray-400 text-xs font-bold">無圖</div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[10px] font-black bg-gray-200 px-2 py-0.5 rounded shrink-0">{a.category}</span>
                          <span className="text-[10px] text-gray-400 shrink-0">{a.published_at?.split('T')[0]}</span>
                          <span className="text-[10px] text-gray-300 ml-auto">{expandedArticleId === a.id ? '▲' : '▼'}</span>
                        </div>
                        <p className="font-bold text-sm text-gray-800 truncate">{a.title}</p>
                        {a.summary && <p className="text-xs text-gray-400 truncate mt-0.5">{a.summary}</p>}
                      </div>
                      <div className="flex flex-col gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                        <button onClick={async () => {
                          setEditingAdminArticle(a);
                          setNewArticle({ title: a.title, category: a.category, imageUrl: a.image_url || '', imagePosition: a.image_position || 'center', summary: a.summary || '', content: a.content || '', igEmbedUrl: a.ig_embed_url || '', placement: a.placement || 'default' });
                          // load existing images
                          try {
                            const res = await fetch(`${API_BASE}/api/v1/articles/${a.id}/images`, { credentials: 'include' });
                            const imgs = await res.json();
                            setArticleImages(Array.isArray(imgs) ? imgs : []);
                          } catch { setArticleImages([]); }
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }} className="text-xs font-bold px-3 py-1 rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50 transition">✏️ 編輯</button>
                        <button onClick={async () => {
                          if (!confirm('確定刪除此文章？')) return;
                          try {
                            await deleteArticle(a.id);
                            showMsg('✅ 文章已刪除');
                            loadArticles();
                            if (editingAdminArticle?.id === a.id) setEditingAdminArticle(null);
                            if (expandedArticleId === a.id) setExpandedArticleId(null);
                          } catch { showMsg('❌ 刪除失敗'); }
                        }} className="text-xs font-bold px-3 py-1 rounded-lg border border-red-200 text-red-400 hover:bg-red-50 transition">🗑 刪除</button>
                      </div>
                    </div>
                    {expandedArticleId === a.id && (
                      <div className="bg-white p-4 border-t border-gray-100">
                        <p className="text-xs font-black text-gray-400 mb-2">內文（直接編輯後儲存）</p>
                        <div data-color-mode="light">
                          <MDEditor
                            value={expandedContent}
                            onChange={v => setExpandedContent(v ?? '')}
                            height={400}
                            preview="live"
                          />
                        </div>
                        <div className="flex gap-2 mt-2">
                          <button onClick={async () => {
                            try {
                              await updateArticle(a.id, { content: expandedContent });
                              showMsg('✅ 內文已更新');
                              loadArticles();
                              setExpandedArticleId(null);
                            } catch { showMsg('❌ 更新失敗'); }
                          }} className="text-xs font-black px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition">💾 儲存內文</button>
                          <button onClick={() => setExpandedArticleId(null)} className="text-xs font-bold px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg transition">取消</button>
                          <button
                            onClick={async () => {
                              setVersionsLoading(true);
                              setPreviewVersion(null);
                              try {
                                const res = await fetch(`${API_BASE}/api/v1/articles/${a.id}/versions`, { credentials: 'include' });
                                setVersions(await res.json());
                              } finally { setVersionsLoading(false); }
                            }}
                            className="text-xs font-bold px-4 py-2 bg-gray-50 hover:bg-gray-100 text-gray-500 border border-gray-200 rounded-lg transition ml-auto">
                            🕐 歷史紀錄
                          </button>
                        </div>

                        {/* 版本歷史面板 */}
                        {versions.length > 0 && expandedArticleId === a.id && (
                          <div className="mt-4 border border-gray-100 rounded-xl overflow-hidden">
                            <div className="bg-gray-50 px-4 py-2 flex items-center justify-between">
                              <span className="text-xs font-black text-gray-600">版本歷史（最多 20 筆）</span>
                              <button onClick={() => { setVersions([]); setPreviewVersion(null); }} className="text-xs text-gray-400 hover:text-red-500">✕ 關閉</button>
                            </div>
                            <div className="divide-y divide-gray-50 max-h-64 overflow-y-auto">
                              {versionsLoading ? (
                                <div className="p-4 text-center text-xs text-gray-400">載入中...</div>
                              ) : versions.map(v => (
                                <div key={v.id} className={`flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition ${previewVersion === v.id ? 'bg-blue-50' : ''}`}>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-bold text-gray-700 truncate">{v.title}</p>
                                    <p className="text-[10px] text-gray-400">
                                      {new Date(v.saved_at).toLocaleString('zh-TW')}
                                      {v.saved_by_name && ` · ${v.saved_by_name}`}
                                    </p>
                                  </div>
                                  <button
                                    onClick={() => setPreviewVersion(previewVersion === v.id ? null : v.id)}
                                    className="text-[10px] font-bold px-2 py-1 rounded border border-gray-200 text-gray-500 hover:border-blue-400 hover:text-blue-600 transition shrink-0">
                                    {previewVersion === v.id ? '收起' : '預覽'}
                                  </button>
                                  <button
                                    onClick={async () => {
                                      if (!confirm(`還原到此版本？\n（${new Date(v.saved_at).toLocaleString('zh-TW')}）`)) return;
                                      try {
                                        await fetch(`${API_BASE}/api/v1/articles/${a.id}/versions/${v.id}/restore`, {
                                          method: 'POST', credentials: 'include',
                                        });
                                        showMsg('✅ 已還原至選定版本');
                                        loadArticles();
                                        setVersions([]);
                                        setExpandedArticleId(null);
                                      } catch { showMsg('❌ 還原失敗'); }
                                    }}
                                    className="text-[10px] font-black px-2 py-1 rounded bg-red-50 border border-red-200 text-red-600 hover:bg-red-100 transition shrink-0">
                                    還原
                                  </button>
                                </div>
                              ))}
                            </div>
                            {/* 預覽選定版本的內文 */}
                            {previewVersion !== null && (() => {
                              const v = versions.find(x => x.id === previewVersion);
                              return v ? (
                                <div className="border-t border-gray-100 p-4 bg-yellow-50">
                                  <p className="text-[10px] font-black text-yellow-700 mb-2">預覽版本內文：{new Date(v.saved_at).toLocaleString('zh-TW')}</p>
                                  <pre className="text-xs text-gray-700 whitespace-pre-wrap font-mono bg-white rounded-lg p-3 border border-yellow-200 max-h-48 overflow-y-auto">{v.content}</pre>
                                </div>
                              ) : null;
                            })()}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                {articles.filter(a => articleFilterCat === '全部' || a.category === articleFilterCat).length === 0 && (
                  <p className="text-gray-400 text-sm text-center py-8">尚無文章</p>
                )}
              </div>
              </>}
            </div>
          </div>
        )}

        {/* === 比賽管理 === */}
        {adminTab === 'game' && (
          <div className="space-y-6">
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
              <h2 className="text-2xl font-black mb-4">選擇比賽</h2>
              {adminGamesLoading ? (
                <p className="text-gray-400 text-sm">載入中...</p>
              ) : (
                <select value={selectedGameId ?? ''} onChange={e => {
                  const id = Number(e.target.value);
                  setSelectedGameId(id || null);
                  const g = adminGames.find(g => g.id === id);
                  if (g) setGameUpdate({ score_home: g.score_home?.toString() ?? '', score_away: g.score_away?.toString() ?? '', status: g.status, game_detail: g.game_detail ?? '' });
                }} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400">
                  <option value="">— 請選擇 CPBL 比賽 —</option>
                  {adminGames.map(g => (
                    <option key={g.id} value={g.id}>
                      #{g.game_detail || '?'} {new Date(g.game_date).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })} {g.team_away} vs {g.team_home} [{g.status}]
                    </option>
                  ))}
                </select>
              )}
            </div>
            {selectedGameId && (
              <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
                <h2 className="text-2xl font-black mb-6">更新比分 / 狀態</h2>
                <form onSubmit={handleGameUpdate} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-black text-gray-500 mb-1">客隊得分</label>
                      <input type="number" min={0} value={gameUpdate.score_away} onChange={e => setGameUpdate(f => ({ ...f, score_away: e.target.value }))} placeholder="客隊得分" className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 mb-1">主隊得分</label>
                      <input type="number" min={0} value={gameUpdate.score_home} onChange={e => setGameUpdate(f => ({ ...f, score_home: e.target.value }))} placeholder="主隊得分" className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-black text-gray-500 mb-1">比賽狀態</label>
                      <select value={gameUpdate.status} onChange={e => setGameUpdate(f => ({ ...f, status: e.target.value }))} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400">
                        <option value="scheduled">賽前 (scheduled)</option>
                        <option value="live">進行中 (live)</option>
                        <option value="final">終場 (final)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 mb-1">局面說明</label>
                      <input type="text" value={gameUpdate.game_detail} onChange={e => setGameUpdate(f => ({ ...f, game_detail: e.target.value }))} placeholder="例：7局上、延長10局" className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                    </div>
                  </div>
                  <button type="submit" className="w-full bg-gray-800 text-white py-3 rounded-xl font-black hover:bg-black transition">更新比賽資料</button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* === 文本速報 === */}
        {adminTab === 'pbp' && (
          <div className="space-y-6">
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
              <h2 className="text-2xl font-black mb-4">選擇比賽</h2>
              {adminGamesLoading ? <p className="text-gray-400 text-sm">載入中...</p> : (
                <select value={selectedGameId ?? ''} onChange={e => setSelectedGameId(Number(e.target.value) || null)} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400">
                  <option value="">— 請選擇比賽 —</option>
                  {adminGames.filter(g => g.status === 'live' || g.status === 'final').map(g => (
                    <option key={g.id} value={g.id}>
                      #{g.game_detail || '?'} {new Date(g.game_date).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })} {g.team_away} vs {g.team_home} [{g.status}]
                    </option>
                  ))}
                </select>
              )}
            </div>
            {selectedGameId && (
              <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
                <h2 className="text-2xl font-black mb-6">新增速報事件</h2>
                <form onSubmit={handleAddPbp} className="space-y-4">
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-black text-gray-500 mb-1">局數</label>
                      <input type="number" min={1} max={15} value={pbpForm.inning} onChange={e => setPbpForm(f => ({ ...f, inning: Number(e.target.value) }))} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 mb-1">上/下半局</label>
                      <select value={pbpForm.is_top ? 'top' : 'bot'} onChange={e => setPbpForm(f => ({ ...f, is_top: e.target.value === 'top' }))} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400">
                        <option value="top">上半局（客隊攻）</option>
                        <option value="bot">下半局（主隊攻）</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 mb-1">局面</label>
                      <input type="text" value={pbpForm.situation} placeholder="例：一死一三壘" onChange={e => setPbpForm(f => ({ ...f, situation: e.target.value }))} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-black text-gray-500 mb-1">打者</label>
                      <input type="text" value={pbpForm.batter_name} placeholder="打者姓名" onChange={e => setPbpForm(f => ({ ...f, batter_name: e.target.value }))} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 mb-1">投手</label>
                      <input type="text" value={pbpForm.pitcher_name} placeholder="投手姓名" onChange={e => setPbpForm(f => ({ ...f, pitcher_name: e.target.value }))} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-black text-gray-500 mb-1">事件描述 *</label>
                    <textarea value={pbpForm.result_text} required placeholder="例：林子傑 右外野三壘打，陳重羽 得分" rows={2} onChange={e => setPbpForm(f => ({ ...f, result_text: e.target.value }))} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400 resize-none" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-black text-gray-500 mb-1">客隊當前得分</label>
                      <input type="number" min={0} value={pbpForm.score_away} onChange={e => setPbpForm(f => ({ ...f, score_away: Number(e.target.value) }))} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 mb-1">主隊當前得分</label>
                      <input type="number" min={0} value={pbpForm.score_home} onChange={e => setPbpForm(f => ({ ...f, score_home: Number(e.target.value) }))} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                    </div>
                  </div>
                  <button type="submit" className="w-full bg-red-600 text-white py-3 rounded-xl font-black hover:bg-red-700 transition">新增速報事件</button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* === 投票管理 === */}
        {adminTab === 'poll' && (
          <div className="space-y-6">
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
              <h2 className="text-2xl font-black mb-6">新增投票主題</h2>
              <form onSubmit={async (e) => {
                e.preventDefault();
                const opts = newPollForm.options.filter(o => o.trim());
                if (opts.length < 2) { showMsg('❌ 至少需要兩個選項'); return; }
                try {
                  await createPoll({ question: newPollForm.question, category: newPollForm.category, ends_at: newPollForm.ends_at || undefined, options: opts });
                  setNewPollForm({ question: '', category: 'general', ends_at: '', options: ['', ''] });
                  showMsg('✅ 投票已建立');
                  getAllPolls().then(setAdminPolls);
                } catch { showMsg('❌ 建立失敗'); }
              }} className="space-y-4">
                <input type="text" required placeholder="投票題目" value={newPollForm.question} onChange={e => setNewPollForm(f => ({ ...f, question: e.target.value }))} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-black text-gray-500 mb-1">分類</label>
                    <select value={newPollForm.category} onChange={e => setNewPollForm(f => ({ ...f, category: e.target.value }))} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400">
                      {['general', 'CPBL', 'NPB', 'WBC', 'MLB'].map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-black text-gray-500 mb-1">截止時間（選填）</label>
                    <input type="datetime-local" value={newPollForm.ends_at} onChange={e => setNewPollForm(f => ({ ...f, ends_at: e.target.value }))} className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="block text-xs font-black text-gray-500">選項（至少2項）</label>
                  {newPollForm.options.map((opt, i) => (
                    <div key={i} className="flex gap-2">
                      <input type="text" value={opt} placeholder={`選項 ${i + 1}`} onChange={e => setNewPollForm(f => { const o = [...f.options]; o[i] = e.target.value; return { ...f, options: o }; })} className="flex-1 border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-red-400" />
                      {newPollForm.options.length > 2 && (
                        <button type="button" onClick={() => setNewPollForm(f => ({ ...f, options: f.options.filter((_, j) => j !== i) }))} className="text-red-400 hover:text-red-600 px-2 font-bold">✕</button>
                      )}
                    </div>
                  ))}
                  <button type="button" onClick={() => setNewPollForm(f => ({ ...f, options: [...f.options, ''] }))} className="text-sm font-bold text-gray-500 hover:text-red-600 transition">+ 新增選項</button>
                </div>
                <button type="submit" className="w-full bg-red-600 text-white py-3 rounded-xl font-black hover:bg-red-700 transition">建立投票</button>
              </form>
            </div>

            <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-black">投票清單 ({adminPolls.length})</h2>
                <button onClick={() => getAllPolls().then(setAdminPolls)} className="text-sm font-bold text-gray-400 hover:text-red-600 transition flex items-center gap-1">
                  <RefreshCw className="w-4 h-4" /> 重新整理
                </button>
              </div>
              <div className="space-y-4">
                {adminPolls.map(poll => (
                  <div key={poll.id} className="p-4 border border-gray-100 rounded-2xl">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${poll.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>{poll.is_active ? '進行中' : '已關閉'}</span>
                          <span className="text-[10px] text-gray-400">{poll.total_votes} 票</span>
                        </div>
                        <p className="font-bold text-sm">{poll.question}</p>
                        <div className="mt-2 space-y-1">
                          {poll.options.map(opt => (
                            <div key={opt.id} className="flex items-center gap-2 text-xs text-gray-500">
                              <div className="h-1.5 bg-gray-100 rounded-full flex-1 max-w-24 overflow-hidden">
                                <div className="h-full bg-red-400 rounded-full" style={{ width: `${opt.percentage}%` }} />
                              </div>
                              <span>{opt.option_text}</span>
                              <span className="text-gray-400">{opt.percentage}%</span>
                              <button onClick={async () => {
                                if (confirm(`刪除選項「${opt.option_text}」？`)) {
                                  await deletePollOption(poll.id, opt.id);
                                  getAllPolls().then(setAdminPolls);
                                }
                              }} className="text-red-300 hover:text-red-500 ml-1">✕</button>
                            </div>
                          ))}
                        </div>
                        {editingPollId === poll.id && (
                          <div className="mt-2 flex gap-2">
                            <input type="text" value={newOptionText} placeholder="新選項文字" onChange={e => setNewOptionText(e.target.value)} className="flex-1 border border-gray-200 rounded-lg px-3 py-1.5 text-xs" />
                            <button onClick={async () => {
                              if (!newOptionText.trim()) return;
                              await addPollOption(poll.id, newOptionText);
                              setNewOptionText(''); setEditingPollId(null);
                              getAllPolls().then(setAdminPolls);
                            }} className="bg-gray-800 text-white px-3 py-1.5 rounded-lg text-xs font-bold">新增</button>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col gap-1">
                        <button onClick={async () => { await updatePoll(poll.id, { is_active: !poll.is_active }); getAllPolls().then(setAdminPolls); }} className={`text-xs font-bold px-3 py-1 rounded-lg border transition ${poll.is_active ? 'border-orange-200 text-orange-600 hover:bg-orange-50' : 'border-green-200 text-green-600 hover:bg-green-50'}`}>{poll.is_active ? '關閉' : '開啟'}</button>
                        <button onClick={() => setEditingPollId(editingPollId === poll.id ? null : poll.id)} className="text-xs font-bold px-3 py-1 rounded-lg border border-gray-200 text-gray-500 hover:border-gray-400 transition">+ 選項</button>
                        <button onClick={async () => {
                          if (confirm('確定刪除此投票及所有票數？')) {
                            await deletePoll(poll.id);
                            getAllPolls().then(setAdminPolls);
                            showMsg('✅ 投票已刪除');
                          }
                        }} className="text-xs font-bold px-3 py-1 rounded-lg border border-red-200 text-red-400 hover:bg-red-50 transition">刪除</button>
                      </div>
                    </div>
                  </div>
                ))}
                {adminPolls.length === 0 && <p className="text-gray-400 text-sm text-center py-8">尚無投票</p>}
              </div>
            </div>
          </div>
        )}

        {/* === 爬蟲控制 === */}
        {adminTab === 'scraper' && (
          <div className="space-y-5">
            {/* 頂部操作列 */}
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black text-gray-900">爬蟲控制台</h2>
              <button
                onClick={() => { setScraperLoading(true); getScraperStatus().then(setScraperStatus).finally(() => setScraperLoading(false)); }}
                className="flex items-center gap-1.5 text-sm font-bold text-gray-500 hover:text-gray-700 transition"
              >
                <RefreshCw className={`w-4 h-4 ${scraperLoading ? 'animate-spin' : ''}`} />
                重新整理狀態
              </button>
            </div>

            {/* 活動紀錄 */}
            <div className="bg-gray-900 rounded-2xl p-4">
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                  <span className="text-white font-black text-sm">活動紀錄</span>
                  {scraperLogs.length > 0 && <span className="text-gray-500 text-xs">({scraperLogs.length})</span>}
                </div>
                {scraperLogs.length > 0 && (
                  <button onClick={() => setScraperLogs([])} className="text-xs text-gray-500 hover:text-gray-300 transition">清除</button>
                )}
              </div>
              <div className="h-36 overflow-y-auto space-y-0.5 pr-1">
                {scraperLogs.length === 0 ? (
                  <p className="text-gray-500 text-xs py-4 text-center">觸發爬蟲後，執行紀錄將顯示於此</p>
                ) : scraperLogs.map((log, i) => (
                  <div key={i} className="flex gap-2 text-xs font-mono leading-5">
                    <span className="text-gray-500 flex-shrink-0 tabular-nums">{log.time}</span>
                    <span className={log.type === 'error' ? 'text-red-400' : log.type === 'warn' ? 'text-yellow-300' : 'text-green-300'}>{log.msg}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 錯誤面板（只在有錯誤時顯示） */}
            {scraperStatus && (() => {
              const errs = Object.entries(scraperStatus).filter(([, v]) => v && typeof v === 'object' && (v as Record<string, unknown>).lastError);
              if (!errs.length) return null;
              return (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
                  <h3 className="font-black text-red-700 text-sm mb-2 flex items-center gap-2">⚠ 爬蟲發生錯誤</h3>
                  <div className="space-y-1">
                    {errs.map(([key, v]) => (
                      <div key={key} className="flex gap-2 text-xs">
                        <span className="font-bold text-red-600 flex-shrink-0 w-28">{key}</span>
                        <span className="text-red-500 truncate">{(v as Record<string, unknown>).lastError as string}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* ── CPBL 欄位 ── */}
            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="bg-red-600 px-6 py-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center font-black text-white text-sm">中</div>
                <div>
                  <h2 className="text-white font-black text-base">CPBL 中華職棒</h2>
                  <p className="text-red-200 text-xs">資料來源：cpbl.com.tw</p>
                </div>
              </div>
              <div className="divide-y divide-gray-100">

                {/* CPBL 比分爬蟲 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scraperStatus?.cpbl?.isRunning ? 'bg-yellow-400 animate-pulse' : scraperStatus?.cpbl?.lastError ? 'bg-red-500' : scraperStatus?.cpbl?.lastRun ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span className="font-bold text-sm text-gray-800">比分爬蟲</span>
                      {scraperStatus?.cpbl?.isRunning && <span className="text-xs text-yellow-600 font-bold animate-pulse">執行中...</span>}
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">今日 CPBL 一軍比賽即時比分</p>
                    {scraperStatus?.cpbl?.lastRun && <p className="text-xs text-gray-400 ml-4">上次：{new Date(scraperStatus.cpbl.lastRun).toLocaleString('zh-TW')}</p>}
                    {scraperStatus?.cpbl?.lastError && <p className="text-xs text-red-500 ml-4 truncate">{scraperStatus.cpbl.lastError}</p>}
                  </div>
                  <button disabled={!!scraperStatus?.cpbl?.isRunning} onClick={async () => {
                    addLog('▶ CPBL 比分爬蟲啟動', 'warn');
                    try { const res = await triggerScraper(); addLog(res.message, 'success'); getScraperStatus().then(setScraperStatus); }
                    catch { addLog('✗ CPBL 比分爬蟲執行失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 transition flex-shrink-0 disabled:opacity-50">
                    <RefreshCw className={`w-3.5 h-3.5 ${scraperStatus?.cpbl?.isRunning ? 'animate-spin' : ''}`} /> 立即執行
                  </button>
                </div>

                {/* CPBL 二軍賽程 — 手動匯入（CPBL API 不提供二軍資料） */}
                <div className="px-6 py-4 border-b border-gray-100">
                  <div className="flex items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full flex-shrink-0 bg-gray-300" />
                        <span className="font-bold text-sm text-gray-800">二軍賽程（手動匯入）</span>
                      </div>
                      <p className="text-xs text-gray-400 ml-4 mt-0.5">CPBL 官方 API 不提供二軍資料，請貼上 JSON 手動匯入</p>
                    </div>
                    <button onClick={() => setShowImportPanel(v => !v)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white rounded-xl text-xs font-bold hover:bg-green-700 transition flex-shrink-0">
                      {showImportPanel ? '關閉' : '匯入資料'}
                    </button>
                  </div>

                  {showImportPanel && (
                    <div className="mt-4 space-y-3">
                      <div className="bg-gray-50 rounded-lg p-3 text-xs text-gray-600 font-mono leading-relaxed">
                        <p className="font-bold text-gray-800 mb-1">JSON 格式範例：</p>
                        <pre className="whitespace-pre-wrap text-[11px]">{`[
  { "date":"2026-03-26","time":"14:05","away":"統一獅","home":"台鋼雄鷹","venue":"皇鷹學院","gameNo":"001" },
  { "date":"2026-03-26","time":"14:05","away":"富邦悍將","home":"味全龍","venue":"斗六","gameNo":"002" }
]`}</pre>
                        <p className="mt-1 text-gray-500">league 預設為 CPBL-B。球隊名稱：中信兄弟、統一獅、富邦悍將、樂天桃猿、台鋼雄鷹、味全龍</p>
                      </div>
                      <textarea
                        value={importJson}
                        onChange={e => setImportJson(e.target.value)}
                        placeholder="在此貼上 JSON 陣列..."
                        className="w-full h-40 text-xs font-mono border border-gray-300 rounded-lg p-3 resize-y focus:outline-none focus:ring-2 focus:ring-green-500"
                      />
                      <div className="flex gap-2">
                        <button
                          disabled={importLoading || !importJson.trim()}
                          onClick={async () => {
                            try {
                              const games: ImportGameItem[] = JSON.parse(importJson);
                              setImportLoading(true);
                              const result = await importGames(games);
                              addLog(`✓ 二軍匯入：${result.message}`, 'success');
                              setImportJson('');
                              setShowImportPanel(false);
                            } catch (e) {
                              addLog(`✗ 匯入失敗：${(e as Error).message}`, 'error');
                            } finally {
                              setImportLoading(false);
                            }
                          }}
                          className="px-4 py-1.5 bg-green-600 text-white rounded-lg text-xs font-bold hover:bg-green-700 disabled:opacity-50 transition">
                          {importLoading ? '匯入中...' : '確認匯入'}
                        </button>
                        <button onClick={() => { setImportJson(''); setShowImportPanel(false); }}
                          className="px-4 py-1.5 bg-gray-200 text-gray-700 rounded-lg text-xs font-bold hover:bg-gray-300 transition">
                          取消
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* CPBL 整季賽程 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scraperStatus?.cpblSchedule?.isRunning ? 'bg-yellow-400 animate-pulse' : scraperStatus?.cpblSchedule?.lastError ? 'bg-red-500' : scraperStatus?.cpblSchedule?.lastRun ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span className="font-bold text-sm text-gray-800">整季賽程</span>
                      {scraperStatus?.cpblSchedule?.isRunning && <span className="text-xs text-yellow-600 font-bold animate-pulse">執行中...</span>}
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">3〜11 月完整熱身賽及例行賽賽程</p>
                    {scraperStatus?.cpblSchedule?.lastRun && <p className="text-xs text-gray-400 ml-4">上次：{new Date(scraperStatus.cpblSchedule.lastRun).toLocaleString('zh-TW')}</p>}
                    {scraperStatus?.cpblSchedule?.lastError && <p className="text-xs text-red-500 ml-4 truncate">{scraperStatus.cpblSchedule.lastError}</p>}
                    <p className="text-xs text-orange-500 ml-4 font-bold">⚠ 背景執行，逐日查詢（3〜5 分鐘）</p>
                  </div>
                  <button disabled={!!scraperStatus?.cpblSchedule?.isRunning} onClick={async () => {
                    addLog('▶ CPBL 整季賽程爬蟲啟動', 'warn');
                    try {
                      const res = await authFetch(`${API_BASE}/api/v1/scraper/trigger-cpbl-schedule`, { method: 'POST' });
                      const data = await res.json(); addLog(data.message, 'success');
                    } catch { addLog('✗ CPBL 賽程爬蟲啟動失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-700 text-white rounded-xl text-xs font-bold hover:bg-red-800 transition flex-shrink-0 disabled:opacity-50">
                    <RefreshCw className={`w-3.5 h-3.5 ${scraperStatus?.cpblSchedule?.isRunning ? 'animate-spin' : ''}`} /> 抓取賽程
                  </button>
                </div>

                {/* CPBL 積分榜 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full flex-shrink-0 bg-gray-300" />
                      <span className="font-bold text-sm text-gray-800">積分榜</span>
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">熱身賽及例行賽 6 支球隊積分榜</p>
                  </div>
                  <button onClick={async () => {
                    addLog('▶ CPBL 積分榜更新', 'warn');
                    try {
                      const res = await authFetch(`${API_BASE}/api/v1/scraper/trigger-cpbl-standings`, { method: 'POST' });
                      const data = await res.json(); addLog(data.message, 'success');
                    } catch { addLog('✗ CPBL 積分榜更新失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500 text-white rounded-xl text-xs font-bold hover:bg-red-600 transition flex-shrink-0">
                    <RefreshCw className="w-3.5 h-3.5" /> 更新積分榜
                  </button>
                </div>

                {/* CPBL 打者賽季成績 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="w-2 h-2 rounded-full flex-shrink-0 bg-gray-300" />
                      <span className="font-bold text-sm text-gray-800">打者賽季成績</span>
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">爬取 CPBL 全體打者當季打擊率、OBP、SLG、OPS</p>
                  </div>
                  <button onClick={async () => {
                    addLog('▶ CPBL 打者賽季成績更新', 'warn');
                    try {
                      const res = await authFetch(`${API_BASE}/api/v1/scraper/trigger-cpbl-player-stats`, {
                        method: 'POST', body: JSON.stringify({ year: 2026 }),
                      });
                      const data = await res.json(); addLog(data.message, 'success');
                    } catch { addLog('✗ CPBL 打者賽季成績更新失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white rounded-xl text-xs font-bold hover:bg-green-700 transition flex-shrink-0">
                    <RefreshCw className="w-3.5 h-3.5" /> 更新成績
                  </button>
                </div>

                {/* CPBL 歷史打者成績重刷 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="w-2 h-2 rounded-full flex-shrink-0 bg-orange-400" />
                      <span className="font-bold text-sm text-gray-800">重刷所有 CPBL 歷史打者成績</span>
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">重新從 CPBL API 抓取所有已結束場次的打者資料（修正打率錯誤用）</p>
                  </div>
                  <button onClick={async () => {
                    addLog('▶ CPBL 歷史打者成績重刷中...', 'warn');
                    try {
                      const res = await authFetch(`${API_BASE}/api/v1/scraper/rescrape-cpbl-all`, { method: 'POST' });
                      const data = await res.json(); addLog(data.message, 'success');
                    } catch { addLog('✗ 重刷失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-500 text-white rounded-xl text-xs font-bold hover:bg-orange-600 transition flex-shrink-0">
                    <RefreshCw className="w-3.5 h-3.5" /> 重刷全部
                  </button>
                </div>

                {/* CPBL 投手賽季成績 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="w-2 h-2 rounded-full flex-shrink-0 bg-gray-300" />
                      <span className="font-bold text-sm text-gray-800">投手賽季成績</span>
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">爬取/聚合 CPBL 全體投手當季防禦率、勝敗救、局數</p>
                  </div>
                  <button onClick={async () => {
                    addLog('▶ CPBL 投手賽季成績更新', 'warn');
                    try {
                      const res = await authFetch(`${API_BASE}/api/v1/scraper/trigger-cpbl-pitcher-stats`, {
                        method: 'POST', body: JSON.stringify({ year: 2026 }),
                      });
                      const data = await res.json(); addLog(data.message, 'success');
                    } catch { addLog('✗ CPBL 投手賽季成績更新失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition flex-shrink-0">
                    <RefreshCw className="w-3.5 h-3.5" /> 更新成績
                  </button>
                </div>

                {/* CPBL 球員名冊 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scraperStatus?.cpblRoster?.isRunning ? 'bg-yellow-400 animate-pulse' : scraperStatus?.cpblRoster?.lastError ? 'bg-red-500' : scraperStatus?.cpblRoster?.lastRun ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span className="font-bold text-sm text-gray-800">球員名冊</span>
                      {scraperStatus?.cpblRoster?.isRunning && <span className="text-xs text-yellow-600 font-bold animate-pulse">執行中...</span>}
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">從 TWBS Wiki 爬取 6 支球隊現役球員資料（含打/投習慣）</p>
                    {scraperStatus?.cpblRoster?.lastRun && <p className="text-xs text-gray-400 ml-4">上次：{new Date(scraperStatus.cpblRoster.lastRun).toLocaleString('zh-TW')}</p>}
                    {scraperStatus?.cpblRoster?.lastError && <p className="text-xs text-red-500 ml-4 truncate">{scraperStatus.cpblRoster.lastError}</p>}
                    <p className="text-xs text-orange-500 ml-4 font-bold">⚠ 背景執行，每隊逐一爬取（含個人頁，約 5 分鐘）</p>
                  </div>
                  <button disabled={!!scraperStatus?.cpblRoster?.isRunning} onClick={async () => {
                    addLog('▶ CPBL 球員名冊爬蟲啟動', 'warn');
                    try {
                      const res = await authFetch(`${API_BASE}/api/v1/scraper/trigger-cpbl-roster`, { method: 'POST' });
                      const data = await res.json(); addLog(data.message, 'success');
                    } catch { addLog('✗ CPBL 名冊爬蟲啟動失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 text-white rounded-xl text-xs font-bold hover:bg-rose-700 transition flex-shrink-0 disabled:opacity-50">
                    <RefreshCw className={`w-3.5 h-3.5 ${scraperStatus?.cpblRoster?.isRunning ? 'animate-spin' : ''}`} /> 更新名冊
                  </button>
                </div>
              </div>
            </div>

            {/* ── NPB 欄位 ── */}
            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="bg-blue-700 px-6 py-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center font-black text-white text-sm">日</div>
                <div>
                  <h2 className="text-white font-black text-base">NPB 日本職棒</h2>
                  <p className="text-blue-200 text-xs">資料來源：npb.jp</p>
                </div>
              </div>
              <div className="divide-y divide-gray-100">

                {/* NPB 一軍比分 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scraperStatus?.npb?.isRunning ? 'bg-yellow-400 animate-pulse' : scraperStatus?.npb?.lastError ? 'bg-red-500' : scraperStatus?.npb?.lastRun ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span className="font-bold text-sm text-gray-800">一軍比分爬蟲</span>
                      {scraperStatus?.npb?.isRunning && <span className="text-xs text-yellow-600 font-bold animate-pulse">執行中...</span>}
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">今日 NPB 一軍比賽比分及速報</p>
                    {scraperStatus?.npb?.lastRun && <p className="text-xs text-gray-400 ml-4">上次：{new Date(scraperStatus.npb.lastRun).toLocaleString('zh-TW')}</p>}
                    {scraperStatus?.npb?.lastError && <p className="text-xs text-red-500 ml-4 truncate">{scraperStatus.npb.lastError}</p>}
                  </div>
                  <button disabled={!!scraperStatus?.npb?.isRunning} onClick={async () => {
                    addLog('▶ NPB 一軍比分爬蟲啟動', 'warn');
                    try { const res = await triggerNpbScraper(); addLog(res.message, 'success'); getScraperStatus().then(setScraperStatus); }
                    catch { addLog('✗ NPB 爬蟲執行失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition flex-shrink-0 disabled:opacity-50">
                    <RefreshCw className={`w-3.5 h-3.5 ${scraperStatus?.npb?.isRunning ? 'animate-spin' : ''}`} /> 立即執行
                  </button>
                </div>

                {/* NPB 一軍 Docomo 逐球補完 */}
                <div className="px-6 py-4 bg-blue-50/60">
                  <div className="flex items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full flex-shrink-0 bg-blue-400" />
                        <span className="font-bold text-sm text-gray-800">Docomo 一軍逐球補完</span>
                      </div>
                      <p className="text-xs text-gray-400 ml-4 mt-0.5">補抓一軍比賽的逐球位置＋文字速報（需 Docomo game_id 與 DB game_id）</p>
                    </div>
                    <button onClick={() => setShowNpbDocomo(v => !v)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 text-white rounded-xl text-xs font-bold hover:bg-blue-800 transition flex-shrink-0">
                      {showNpbDocomo ? '關閉' : '補完一軍'}
                    </button>
                  </div>
                  {showNpbDocomo && (
                    <div className="mt-3 ml-4 space-y-2">
                      <div className="flex flex-wrap gap-2 items-end">
                        <div className="flex flex-col gap-1">
                          <label className="text-xs text-gray-500 font-bold">Docomo game_id</label>
                          <input
                            type="text"
                            placeholder="例：2021038858"
                            value={npbDocomoForm.docomoGameId}
                            onChange={e => setNpbDocomoForm(f => ({ ...f, docomoGameId: e.target.value }))}
                            className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs w-36 focus:outline-none focus:ring-2 focus:ring-blue-400"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-xs text-gray-500 font-bold">DB game_id</label>
                          <input
                            type="number"
                            placeholder="例：456"
                            value={npbDocomoForm.dbGameId}
                            onChange={e => setNpbDocomoForm(f => ({ ...f, dbGameId: e.target.value }))}
                            className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs w-28 focus:outline-none focus:ring-2 focus:ring-blue-400"
                          />
                        </div>
                        <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                          <input type="checkbox" checked={npbDocomoForm.isFinal}
                            onChange={e => setNpbDocomoForm(f => ({ ...f, isFinal: e.target.checked }))}
                            className="rounded" />
                          已完賽（補完個別打席文件）
                        </label>
                        <button
                          disabled={npbDocomoLoading || !npbDocomoForm.docomoGameId || !npbDocomoForm.dbGameId}
                          onClick={async () => {
                            const dbId = parseInt(npbDocomoForm.dbGameId, 10);
                            if (!npbDocomoForm.docomoGameId || !dbId) return;
                            setNpbDocomoLoading(true);
                            addLog(`▶ Docomo 一軍補完 (docomoId=${npbDocomoForm.docomoGameId}, dbId=${dbId})`, 'warn');
                            try {
                              const res = await rescrapeNpbDocomoGame(npbDocomoForm.docomoGameId, dbId, npbDocomoForm.isFinal);
                              addLog(`${res.success ? '✓' : '✗'} ${res.message}`, res.success ? 'success' : 'error');
                            } catch { addLog('✗ 一軍補完失敗', 'error'); }
                            finally { setNpbDocomoLoading(false); }
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition disabled:opacity-50">
                          <RefreshCw className={`w-3.5 h-3.5 ${npbDocomoLoading ? 'animate-spin' : ''}`} />
                          {npbDocomoLoading ? '補完中...' : '執行補完'}
                        </button>
                      </div>
                      <p className="text-xs text-gray-400">從 Docomo URL <code className="bg-gray-100 px-1 rounded">game_id=XXXXXXX</code> 取得 game_id；DB game_id 是 games.id（一軍場次）</p>
                    </div>
                  )}
                </div>

                {/* NPB ID 查詢 */}
                <NpbGameIdLookup />

                {/* Docomo + Sanspo 合併爬蟲 */}
                <div className="bg-indigo-50 border border-indigo-100 rounded-2xl mx-4 mb-2 p-4 space-y-3">
                  <div className="flex items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scraperStatus?.combinedNpb?.isRunning ? 'bg-yellow-400 animate-pulse' : scraperStatus?.combinedNpb?.lastError ? 'bg-red-500' : scraperStatus?.combinedNpb?.lastRun ? 'bg-green-500' : 'bg-gray-300'}`} />
                        <span className="font-bold text-sm text-gray-800">NPB 一軍 雙來源合併</span>
                        <span className="text-xs bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded-full font-medium">Docomo + Sanspo</span>
                        {scraperStatus?.combinedNpb?.isRunning && <span className="text-xs text-yellow-600 font-bold animate-pulse">執行中...</span>}
                      </div>
                      <p className="text-xs text-gray-500 ml-4 mt-0.5">
                        Docomo 取打者姓名 → Sanspo 取逐球座標＋球速＋球種 → 自動姓名補完
                      </p>
                      {scraperStatus?.combinedNpb?.lastRun && (
                        <p className="text-xs text-gray-400 ml-4">上次：{new Date(scraperStatus.combinedNpb.lastRun).toLocaleString('zh-TW')}</p>
                      )}
                      {scraperStatus?.combinedNpb?.lastResult && (
                        <p className="text-xs text-gray-500 ml-4 truncate">{scraperStatus.combinedNpb.lastResult}</p>
                      )}
                    </div>
                    <button
                      disabled={!!scraperStatus?.combinedNpb?.isRunning}
                      onClick={async () => {
                        addLog('▶ NPB 一軍合併爬蟲啟動（Docomo + Sanspo + 姓名補完）', 'warn');
                        try {
                          const data = await triggerCombinedNpbScraper();
                          addLog(data.message, 'success');
                          getScraperStatus().then(setScraperStatus);
                        } catch { addLog('✗ 合併爬蟲執行失敗', 'error'); }
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition flex-shrink-0 disabled:opacity-50">
                      <RefreshCw className={`w-3.5 h-3.5 ${scraperStatus?.combinedNpb?.isRunning ? 'animate-spin' : ''}`} />
                      立即執行
                    </button>
                  </div>

                  {/* 步驟說明 */}
                  <div className="ml-4 flex gap-3 text-xs text-gray-500">
                    <span className="flex items-center gap-1"><span className="w-4 h-4 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-[10px]">1</span>Docomo 打席文字速報</span>
                    <span className="text-gray-300">→</span>
                    <span className="flex items-center gap-1"><span className="w-4 h-4 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center font-bold text-[10px]">2</span>Sanspo 全場逐球座標</span>
                    <span className="text-gray-300">→</span>
                    <span className="flex items-center gap-1"><span className="w-4 h-4 rounded-full bg-green-100 text-green-600 flex items-center justify-center font-bold text-[10px]">3</span>姓名自動補完</span>
                  </div>

                  {/* 手動補完面板 */}
                  <CombinedManualPanel addLog={addLog} />
                </div>

                {/* NPB 二軍比分 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scraperStatus?.npbFarm?.isRunning ? 'bg-yellow-400 animate-pulse' : scraperStatus?.npbFarm?.lastError ? 'bg-red-500' : scraperStatus?.npbFarm?.lastRun ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span className="font-bold text-sm text-gray-800">二軍比分爬蟲</span>
                      {scraperStatus?.npbFarm?.isRunning && <span className="text-xs text-yellow-600 font-bold animate-pulse">執行中...</span>}
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">今日 NPB 二軍比賽比分及數據</p>
                    {scraperStatus?.npbFarm?.lastRun && <p className="text-xs text-gray-400 ml-4">上次：{new Date(scraperStatus.npbFarm.lastRun).toLocaleString('zh-TW')}</p>}
                    {scraperStatus?.npbFarm?.lastError && <p className="text-xs text-red-500 ml-4 truncate">{scraperStatus.npbFarm.lastError}</p>}
                  </div>
                  <button disabled={!!scraperStatus?.npbFarm?.isRunning} onClick={async () => {
                    addLog('▶ NPB 二軍比分爬蟲啟動', 'warn');
                    try {
                      const res = await authFetch(`${API_BASE}/api/v1/scraper/trigger-npb-farm`, { method: 'POST' });
                      const data = await res.json(); addLog(data.message, 'success'); getScraperStatus().then(setScraperStatus);
                    } catch { addLog('✗ 二軍爬蟲執行失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 text-white rounded-xl text-xs font-bold hover:bg-sky-700 transition flex-shrink-0 disabled:opacity-50">
                    <RefreshCw className={`w-3.5 h-3.5 ${scraperStatus?.npbFarm?.isRunning ? 'animate-spin' : ''}`} /> 立即執行
                  </button>
                </div>

                {/* Yahoo 二軍比分爬蟲 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scraperStatus?.yahooFarm?.isRunning ? 'bg-yellow-400 animate-pulse' : scraperStatus?.yahooFarm?.lastResult?.startsWith('❌') ? 'bg-red-500' : scraperStatus?.yahooFarm?.lastRun ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span className="font-bold text-sm text-gray-800">Yahoo 二軍比分爬蟲</span>
                      {scraperStatus?.yahooFarm?.isRunning && <span className="text-xs text-yellow-600 font-bold animate-pulse">執行中...</span>}
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">從 Yahoo Baseball 抓取今日二軍各局比分、安打、失策</p>
                    {scraperStatus?.yahooFarm?.lastRun && <p className="text-xs text-gray-400 ml-4">上次：{new Date(scraperStatus.yahooFarm.lastRun).toLocaleString('zh-TW')}</p>}
                    {scraperStatus?.yahooFarm?.lastResult && <p className="text-xs text-gray-500 ml-4 truncate">{scraperStatus.yahooFarm.lastResult}</p>}
                  </div>
                  <button disabled={!!scraperStatus?.yahooFarm?.isRunning} onClick={async () => {
                    addLog('▶ Yahoo 二軍比分爬蟲啟動', 'warn');
                    try {
                      const res = await triggerYahooFarmScraper();
                      addLog(res.message, 'success');
                      getScraperStatus().then(setScraperStatus);
                    } catch { addLog('✗ Yahoo 二軍爬蟲執行失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 text-white rounded-xl text-xs font-bold hover:bg-violet-700 transition flex-shrink-0 disabled:opacity-50">
                    <RefreshCw className={`w-3.5 h-3.5 ${scraperStatus?.yahooFarm?.isRunning ? 'animate-spin' : ''}`} /> 立即執行
                  </button>
                </div>

                {/* Yahoo 二軍月賽程爬蟲 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scraperStatus?.yahooFarmSchedule?.isRunning ? 'bg-yellow-400 animate-pulse' : scraperStatus?.yahooFarmSchedule?.lastError ? 'bg-red-500' : scraperStatus?.yahooFarmSchedule?.lastRun ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span className="font-bold text-sm text-gray-800">Yahoo 二軍賽程爬蟲</span>
                      {scraperStatus?.yahooFarmSchedule?.isRunning && <span className="text-xs text-yellow-600 font-bold animate-pulse">執行中...</span>}
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">從 Yahoo Baseball 抓取當月 NPB 二軍完整賽程（含已排定場次）</p>
                    {scraperStatus?.yahooFarmSchedule?.lastRun && <p className="text-xs text-gray-400 ml-4">上次：{new Date(scraperStatus.yahooFarmSchedule.lastRun).toLocaleString('zh-TW')}</p>}
                    {scraperStatus?.yahooFarmSchedule?.lastResult && <p className="text-xs text-gray-500 ml-4 truncate">{scraperStatus.yahooFarmSchedule.lastResult}</p>}
                  </div>
                  <button disabled={!!scraperStatus?.yahooFarmSchedule?.isRunning} onClick={async () => {
                    addLog('▶ Yahoo 二軍賽程爬蟲啟動', 'warn');
                    try {
                      const res = await triggerYahooFarmScheduleScraper();
                      addLog(res.message, 'success');
                      getScraperStatus().then(setScraperStatus);
                    } catch { addLog('✗ Yahoo 二軍賽程爬蟲執行失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 text-white rounded-xl text-xs font-bold hover:bg-violet-700 transition flex-shrink-0 disabled:opacity-50">
                    <RefreshCw className={`w-3.5 h-3.5 ${scraperStatus?.yahooFarmSchedule?.isRunning ? 'animate-spin' : ''}`} /> 爬取賽程
                  </button>
                </div>

                {/* NPB 一軍積分榜 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full flex-shrink-0 bg-gray-300" />
                      <span className="font-bold text-sm text-gray-800">一軍積分榜</span>
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">セントラル・パシフィック聯盟積分榜</p>
                  </div>
                  <button onClick={async () => {
                    addLog('▶ NPB 積分榜更新', 'warn');
                    try {
                      const res = await authFetch(`${API_BASE}/api/v1/scraper/trigger-npb-standings`, { method: 'POST' });
                      const data = await res.json(); addLog(data.message, 'success');
                    } catch { addLog('✗ NPB 積分榜更新失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-500 text-white rounded-xl text-xs font-bold hover:bg-blue-600 transition flex-shrink-0">
                    <RefreshCw className="w-3.5 h-3.5" /> 更新積分榜
                  </button>
                </div>

                {/* NPB 整季賽程 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scraperStatus?.npbSchedule?.isRunning ? 'bg-yellow-400 animate-pulse' : scraperStatus?.npbSchedule?.lastError ? 'bg-red-500' : scraperStatus?.npbSchedule?.lastRun ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span className="font-bold text-sm text-gray-800">整季賽程</span>
                      {scraperStatus?.npbSchedule?.isRunning && <span className="text-xs text-yellow-600 font-bold animate-pulse">執行中...</span>}
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">3〜11 月完整例行賽賽程（含開幕戦）</p>
                    {scraperStatus?.npbSchedule?.lastRun && <p className="text-xs text-gray-400 ml-4">上次：{new Date(scraperStatus.npbSchedule.lastRun).toLocaleString('zh-TW')}</p>}
                    {scraperStatus?.npbSchedule?.lastError && <p className="text-xs text-red-500 ml-4 truncate">{scraperStatus.npbSchedule.lastError}</p>}
                    <p className="text-xs text-orange-500 ml-4 font-bold">⚠ 耗時較長</p>
                  </div>
                  <button disabled={!!scraperStatus?.npbSchedule?.isRunning} onClick={async () => {
                    addLog('▶ NPB 整季賽程爬蟲啟動', 'warn');
                    try {
                      const res = await authFetch(`${API_BASE}/api/v1/scraper/trigger-npb-schedule`, { method: 'POST' });
                      const data = await res.json(); addLog(data.message, 'success');
                    } catch { addLog('✗ NPB 賽程爬蟲失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition flex-shrink-0 disabled:opacity-50">
                    <RefreshCw className={`w-3.5 h-3.5 ${scraperStatus?.npbSchedule?.isRunning ? 'animate-spin' : ''}`} /> 抓取賽程
                  </button>
                </div>

                {/* NPB 一軍名冊 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scraperStatus?.npbRoster?.isRunning ? 'bg-yellow-400 animate-pulse' : scraperStatus?.npbRoster?.lastError ? 'bg-red-500' : scraperStatus?.npbRoster?.lastRun ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span className="font-bold text-sm text-gray-800">一軍球員名冊</span>
                      {scraperStatus?.npbRoster?.isRunning && <span className="text-xs text-yellow-600 font-bold animate-pulse">執行中...</span>}
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">12 支球隊現役名冊</p>
                    {scraperStatus?.npbRoster?.lastRun && <p className="text-xs text-gray-400 ml-4">上次：{new Date(scraperStatus.npbRoster.lastRun).toLocaleString('zh-TW')}</p>}
                    {scraperStatus?.npbRoster?.lastError && <p className="text-xs text-red-500 ml-4 truncate">{scraperStatus.npbRoster.lastError}</p>}
                    <p className="text-xs text-orange-500 ml-4 font-bold">⚠ 耗時較長（約 60 秒）</p>
                  </div>
                  <button disabled={!!scraperStatus?.npbRoster?.isRunning} onClick={async () => {
                    addLog('▶ NPB 一軍名冊爬蟲啟動', 'warn');
                    try {
                      const res = await authFetch(`${API_BASE}/api/v1/scraper/trigger-npb-roster`, { method: 'POST' });
                      const data = await res.json(); addLog(data.message, 'success');
                    } catch { addLog('✗ NPB 名冊爬蟲失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 text-white rounded-xl text-xs font-bold hover:bg-teal-700 transition flex-shrink-0 disabled:opacity-50">
                    <RefreshCw className={`w-3.5 h-3.5 ${scraperStatus?.npbRoster?.isRunning ? 'animate-spin' : ''}`} /> 更新名冊
                  </button>
                </div>

                {/* NPB 二軍獨立球隊名冊 Yahoo */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scraperStatus?.npbFarmRoster?.isRunning ? 'bg-yellow-400 animate-pulse' : scraperStatus?.npbFarmRoster?.lastError ? 'bg-red-500' : scraperStatus?.npbFarmRoster?.lastRun ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <span className="font-bold text-sm text-gray-800">二軍獨立球隊名冊</span>
                      {scraperStatus?.npbFarmRoster?.isRunning && <span className="text-xs text-yellow-600 font-bold animate-pulse">執行中...</span>}
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">從 baseball.yahoo.co.jp 爬取 ハヤテ・オイシックス 名冊</p>
                    {scraperStatus?.npbFarmRoster?.lastRun && <p className="text-xs text-gray-400 ml-4">上次：{new Date(scraperStatus.npbFarmRoster.lastRun).toLocaleString('zh-TW')}</p>}
                    {scraperStatus?.npbFarmRoster?.lastError && <p className="text-xs text-red-500 ml-4 truncate">{scraperStatus.npbFarmRoster.lastError}</p>}
                  </div>
                  <button disabled={!!scraperStatus?.npbFarmRoster?.isRunning} onClick={async () => {
                    addLog('▶ 二軍獨立球隊名冊爬蟲啟動', 'warn');
                    try {
                      const res = await authFetch(`${API_BASE}/api/v1/scraper/trigger-npb-farm-roster`, { method: 'POST' });
                      const data = await res.json(); addLog(data.message, 'success');
                    } catch { addLog('✗ 二軍名冊爬蟲失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-500 text-white rounded-xl text-xs font-bold hover:bg-sky-600 transition flex-shrink-0 disabled:opacity-50">
                    <RefreshCw className={`w-3.5 h-3.5 ${scraperStatus?.npbFarmRoster?.isRunning ? 'animate-spin' : ''}`} /> 更新名冊
                  </button>
                </div>

                {/* 主客場互換重複清除 */}
                <div className="flex items-center gap-4 px-6 py-4 bg-orange-50/40">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full flex-shrink-0 bg-orange-400" />
                      <span className="font-bold text-sm text-gray-800">清除主客場互換重複場次</span>
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">刪除同一天同兩隊但主客場顛倒的重複記錄（優先保留有比分、分數較高、場地符合主場的那筆）</p>
                  </div>
                  <button onClick={async () => {
                    addLog('▶ 清除主客場互換重複場次…', 'warn');
                    try {
                      const result = await cleanupSwappedDuplicates();
                      addLog(`✓ ${result.message}`, 'success');
                    } catch { addLog('✗ 清除失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 text-white rounded-xl text-xs font-bold hover:bg-orange-700 transition flex-shrink-0">
                    <RefreshCw className="w-3.5 h-3.5" /> 立即清除
                  </button>
                </div>

                {/* Docomo 二軍爬蟲（投球位置 + 打投成績）*/}
                <div className="flex items-center gap-4 px-6 py-4 bg-teal-50/40">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${scraperStatus?.docomoFarm?.isRunning ? 'bg-green-400 animate-pulse' : 'bg-gray-300'}`} />
                      <span className="font-bold text-sm text-gray-800">Docomo 二軍（今日比分 + 投球位置）</span>
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">抓取今日二軍比賽比分、打投成績、投球位置圖資料</p>
                    {scraperStatus?.docomoFarm?.lastResult && <p className="text-xs text-gray-500 ml-4 truncate">{scraperStatus.docomoFarm.lastResult}</p>}
                    {scraperStatus?.docomoFarm?.lastError && <p className="text-xs text-red-500 ml-4 truncate">{scraperStatus.docomoFarm.lastError}</p>}
                  </div>
                  <button disabled={!!scraperStatus?.docomoFarm?.isRunning} onClick={async () => {
                    addLog('▶ Docomo 二軍爬蟲啟動', 'warn');
                    try {
                      const res = await authFetch(`${API_BASE}/api/v1/scraper/trigger-docomo-farm`, { method: 'POST' });
                      const data = await res.json(); addLog(data.message, 'success');
                    } catch { addLog('✗ Docomo 爬蟲失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 text-white rounded-xl text-xs font-bold hover:bg-teal-700 transition flex-shrink-0 disabled:opacity-50">
                    <RefreshCw className={`w-3.5 h-3.5 ${scraperStatus?.docomoFarm?.isRunning ? 'animate-spin' : ''}`} /> 更新今日
                  </button>
                </div>

                {/* Docomo 二軍逐球補完 */}
                <div className="px-6 py-4 bg-teal-50/60">
                  <div className="flex items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full flex-shrink-0 bg-gray-300" />
                        <span className="font-bold text-sm text-gray-800">Docomo 二軍逐球補完</span>
                      </div>
                      <p className="text-xs text-gray-400 ml-4 mt-0.5">指定場次補抓全場每個打席的逐球資料（需 Docomo game_id 與 DB game_id）</p>
                    </div>
                    <button onClick={() => setShowBackfillDocomo(v => !v)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 text-white rounded-xl text-xs font-bold hover:bg-teal-800 transition flex-shrink-0">
                      {showBackfillDocomo ? '關閉' : '補完逐球'}
                    </button>
                  </div>
                  {showBackfillDocomo && (
                    <div className="mt-3 ml-4 space-y-2">
                      <div className="flex flex-wrap gap-2 items-end">
                        <div className="flex flex-col gap-1">
                          <label className="text-xs text-gray-500 font-bold">Docomo game_id</label>
                          <input
                            type="number"
                            placeholder="例：2021040364"
                            value={backfillDocomoForm.docomoGameId}
                            onChange={e => setBackfillDocomoForm(f => ({ ...f, docomoGameId: e.target.value }))}
                            className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs w-36 focus:outline-none focus:ring-2 focus:ring-teal-400"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-xs text-gray-500 font-bold">DB game_id</label>
                          <input
                            type="number"
                            placeholder="例：123"
                            value={backfillDocomoForm.dbGameId}
                            onChange={e => setBackfillDocomoForm(f => ({ ...f, dbGameId: e.target.value }))}
                            className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs w-28 focus:outline-none focus:ring-2 focus:ring-teal-400"
                          />
                        </div>
                        <button
                          disabled={backfillDocomoLoading || !backfillDocomoForm.docomoGameId || !backfillDocomoForm.dbGameId}
                          onClick={async () => {
                            const dId = parseInt(backfillDocomoForm.docomoGameId, 10);
                            const dbId = parseInt(backfillDocomoForm.dbGameId, 10);
                            if (!dId || !dbId) return;
                            setBackfillDocomoLoading(true);
                            addLog(`▶ Docomo 逐球補完 (docomoId=${dId}, dbId=${dbId})`, 'warn');
                            try {
                              const res = await backfillDocomoPitch(dId, dbId);
                              addLog(`${res.success ? '✓' : '✗'} ${res.message}（共 ${res.saved} 筆）`, res.success ? 'success' : 'error');
                            } catch { addLog('✗ 逐球補完失敗', 'error'); }
                            finally { setBackfillDocomoLoading(false); }
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 text-white rounded-xl text-xs font-bold hover:bg-teal-700 transition disabled:opacity-50">
                          <RefreshCw className={`w-3.5 h-3.5 ${backfillDocomoLoading ? 'animate-spin' : ''}`} />
                          {backfillDocomoLoading ? '補完中...' : '執行補完'}
                        </button>
                      </div>
                      <p className="text-xs text-gray-400">Docomo game_id 從 URL <code className="bg-gray-100 px-1 rounded">game_id=XXXXXXX</code> 取得；DB game_id 是我們資料庫的 farm_games.id</p>
                    </div>
                  )}
                </div>

                {/* Yahoo 二軍打者逐回成績補完 */}
                <div className="border-t border-gray-100 px-6 py-4">
                  <div className="flex items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full flex-shrink-0 bg-orange-400" />
                        <span className="font-bold text-sm text-gray-800">Yahoo 二軍打者逐回成績補完</span>
                      </div>
                      <p className="text-xs text-gray-400 ml-4 mt-0.5">從 baseball.yahoo.co.jp 補抓指定比賽的打者逐回打席結果（at_bat_results）</p>
                    </div>
                    <button onClick={() => setShowBackfillYahoo(v => !v)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 text-white rounded-xl text-xs font-bold hover:bg-orange-700 transition flex-shrink-0">
                      {showBackfillYahoo ? '關閉' : '補完逐回'}
                    </button>
                  </div>
                  {showBackfillYahoo && (
                    <div className="mt-3 ml-4 space-y-2">
                      <div className="flex flex-wrap gap-2 items-end">
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-bold text-gray-500 uppercase">Yahoo Game ID</label>
                          <input
                            type="text"
                            placeholder="例：2021040475"
                            value={backfillYahooForm.yahooGameId}
                            onChange={e => setBackfillYahooForm(f => ({ ...f, yahooGameId: e.target.value }))}
                            className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs w-36 focus:outline-none focus:ring-2 focus:ring-orange-400"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-bold text-gray-500 uppercase">DB Game ID</label>
                          <input
                            type="number"
                            placeholder="例：123"
                            value={backfillYahooForm.dbGameId}
                            onChange={e => setBackfillYahooForm(f => ({ ...f, dbGameId: e.target.value }))}
                            className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs w-28 focus:outline-none focus:ring-2 focus:ring-orange-400"
                          />
                        </div>
                        <button
                          disabled={backfillYahooLoading || !backfillYahooForm.yahooGameId || !backfillYahooForm.dbGameId}
                          onClick={async () => {
                            const dbId = parseInt(backfillYahooForm.dbGameId, 10);
                            if (!backfillYahooForm.yahooGameId || !dbId) return;
                            setBackfillYahooLoading(true);
                            addLog(`▶ Yahoo 逐回成績補完 (yahooId=${backfillYahooForm.yahooGameId}, dbId=${dbId})`, 'warn');
                            try {
                              const res = await backfillYahooBatterStats(backfillYahooForm.yahooGameId, dbId);
                              addLog(`${res.success ? '✓' : '✗'} ${res.message}`, res.success ? 'success' : 'error');
                            } catch { addLog('✗ Yahoo 逐回成績補完失敗', 'error'); }
                            finally { setBackfillYahooLoading(false); }
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 text-white rounded-xl text-xs font-bold hover:bg-orange-700 transition disabled:opacity-50">
                          <RefreshCw className={`w-3.5 h-3.5 ${backfillYahooLoading ? 'animate-spin' : ''}`} />
                          {backfillYahooLoading ? '補完中...' : '執行補完'}
                        </button>
                      </div>
                      <p className="text-xs text-gray-400">Yahoo Game ID 可從 <code className="bg-gray-100 px-1 rounded">baseball.yahoo.co.jp/npb/game/XXXXXXX/stats</code> URL 取得（與 Docomo game_id 相同）</p>
                    </div>
                  )}
                </div>

                {/* Yahoo 二軍逐回成績批量補完 */}
                <div className="border-t border-gray-100 px-6 py-4">
                  <div className="flex items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full flex-shrink-0 bg-red-400" />
                        <span className="font-bold text-sm text-gray-800">Yahoo 二軍逐回成績批量補完</span>
                      </div>
                      <p className="text-xs text-gray-400 ml-4 mt-0.5">一鍵補完所有過去缺少 at_bat_results 的已完賽二軍比賽（2026年 3~5 月）</p>
                      <p className="text-xs text-red-500 ml-4 font-bold">⚠ 背景執行（約 10~20 分鐘，可隨時查詢進度）</p>
                    </div>
                    <button
                      disabled={batchYahooLoading || batchYahooStatus?.isRunning}
                      onClick={async () => {
                        setBatchYahooLoading(true);
                        addLog('▶ 開始批量補完 Yahoo 二軍逐回成績', 'warn');
                        try {
                          const res = await triggerBatchYahooBackfill();
                          setBatchYahooStatus(res.status);
                          addLog(res.message, 'success');
                        } catch { addLog('✗ 批量補完啟動失敗', 'error'); }
                        finally { setBatchYahooLoading(false); }
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 transition disabled:opacity-50 flex-shrink-0">
                      <RefreshCw className={`w-3.5 h-3.5 ${batchYahooLoading || batchYahooStatus?.isRunning ? 'animate-spin' : ''}`} />
                      {batchYahooStatus?.isRunning ? '補完中...' : '一鍵補完所有'}
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          const res = await getBatchYahooBackfillStatus();
                          setBatchYahooStatus(res.status);
                          addLog(`進度：${res.status.done}/${res.status.total} — ${res.status.message}`, 'success');
                        } catch { addLog('✗ 查詢進度失敗', 'error'); }
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-200 text-gray-700 rounded-xl text-xs font-bold hover:bg-gray-300 transition flex-shrink-0">
                      查詢進度
                    </button>
                  </div>
                  {batchYahooStatus && (
                    <div className="mt-3 ml-4 bg-gray-50 rounded-lg px-3 py-2 text-xs space-y-1">
                      <div className="flex gap-4">
                        <span>總計：<strong>{batchYahooStatus.total}</strong></span>
                        <span>已完成：<strong className="text-green-600">{batchYahooStatus.done}</strong></span>
                        <span>失敗：<strong className="text-red-500">{batchYahooStatus.failed}</strong></span>
                        <span className={`font-bold ${batchYahooStatus.isRunning ? 'text-orange-500' : 'text-gray-500'}`}>
                          {batchYahooStatus.isRunning ? '執行中' : '已停止'}
                        </span>
                      </div>
                      <p className="text-gray-500">{batchYahooStatus.message}</p>
                      {batchYahooStatus.total > 0 && (
                        <div className="w-full bg-gray-200 rounded-full h-1.5 mt-1">
                          <div
                            className="bg-red-500 h-1.5 rounded-full transition-all"
                            style={{ width: `${Math.round((batchYahooStatus.done / batchYahooStatus.total) * 100)}%` }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* NPB 二軍全季賽程補抓 */}
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full flex-shrink-0 bg-gray-300" />
                      <span className="font-bold text-sm text-gray-800">二軍全季賽程補抓</span>
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">從 npb.jp/farm 補抓 3〜11 月完整賽程及順位表</p>
                    <p className="text-xs text-orange-500 ml-4 font-bold">⚠ 背景執行（約 5 分鐘）</p>
                  </div>
                  <button onClick={async () => {
                    addLog('▶ NPB 二軍全季賽程補抓啟動', 'warn');
                    try {
                      const res = await authFetch(`${API_BASE}/api/v1/scraper/backfill-npb-farm`, { method: 'POST' });
                      const data = await res.json(); addLog(data.message, 'success');
                    } catch { addLog('✗ 二軍全季補抓啟動失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 text-white rounded-xl text-xs font-bold hover:bg-blue-800 transition flex-shrink-0">
                    <RefreshCw className="w-3.5 h-3.5" /> 補抓全季
                  </button>
                </div>

                {/* NPB 文字速報補抓 */}
                <div className="flex items-center gap-4 px-6 py-4 bg-orange-50/40">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full flex-shrink-0 bg-gray-300" />
                      <span className="font-bold text-sm text-gray-800">文字速報補抓</span>
                    </div>
                    <p className="text-xs text-gray-400 ml-4 mt-0.5">從 npb.jp 重新補抓所有已完賽場次的速報資料</p>
                    <p className="text-xs text-orange-500 ml-4 font-bold">⚠ 耗時較長（每場約 1 秒），背景執行</p>
                  </div>
                  <button onClick={async () => {
                    addLog('▶ 文字速報補抓啟動', 'warn');
                    try { const res = await triggerPbpBackfill(); addLog(res.message, 'success'); }
                    catch { addLog('✗ 文字速報補抓啟動失敗', 'error'); }
                  }} className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-500 text-white rounded-xl text-xs font-bold hover:bg-orange-600 transition flex-shrink-0">
                    <RefreshCw className="w-3.5 h-3.5" /> 補抓速報
                  </button>
                </div>
              </div>
            </div>

            {/* 自動排程 */}
            <div className="bg-gray-50 p-5 rounded-2xl border border-gray-200">
              <h3 className="font-black text-gray-700 mb-3 flex items-center gap-1.5"><span>⏰</span> 自動排程</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  ['CPBL 一軍比分', '每 1 分鐘（TWN 14:00–23:00）'],
                  ['CPBL 二軍比分', '每 1 分鐘（TWN 11:00–20:00）'],
                  ['NPB 一軍比分', '每 1 分鐘（JST 13:00–22:00）'],
                  ['NPB 二軍比分', '每 1 分鐘（JST 11:00–19:00）'],
                  ['NPB 即時速報', '每 30 秒（JST 13:00–23:00）'],
                  ['CPBL+NPB 賽程', '每日 02:00 UTC'],
                  ['CPBL 名冊', '每週一 00:00 UTC'],
                ].map(([label, timing]) => (
                  <div key={label} className="flex justify-between bg-white rounded-xl px-3 py-2 border border-gray-100">
                    <span className="text-gray-600">{label}</span>
                    <span className="font-bold text-gray-700">{timing}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* === 數據分析 === */}
        {adminTab === 'analytics' && (
          <div className="space-y-6">
            {analyticsLoading ? (
              <div className="text-center py-16 text-gray-400 font-bold">載入中...</div>
            ) : analytics ? (
              <>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                  {[
                    { label: '文章數', value: analytics.articles, color: 'bg-blue-50 text-blue-700' },
                    { label: '會員數', value: analytics.users, color: 'bg-purple-50 text-purple-700' },
                    { label: 'CPBL場次', value: analytics.cpbl_games, color: 'bg-red-50 text-red-700' },
                    { label: '投票主題', value: analytics.polls, color: 'bg-green-50 text-green-700' },
                    { label: '總投票數', value: analytics.total_votes, color: 'bg-orange-50 text-orange-700' },
                  ].map(stat => (
                    <div key={stat.label} className={`${stat.color} rounded-2xl p-4 text-center`}>
                      <div className="text-3xl font-black">{stat.value.toLocaleString()}</div>
                      <div className="text-xs font-bold mt-1 opacity-70">{stat.label}</div>
                    </div>
                  ))}
                </div>
                <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
                  <h2 className="text-xl font-black mb-4">熱門投票 Top 5</h2>
                  <div className="space-y-3">
                    {analytics.top_polls.map((p, i) => (
                      <div key={p.id} className="flex items-center gap-3">
                        <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black ${i === 0 ? 'bg-yellow-400 text-white' : i === 1 ? 'bg-gray-300 text-white' : i === 2 ? 'bg-amber-600 text-white' : 'bg-gray-100 text-gray-500'}`}>{i + 1}</span>
                        <div className="flex-1">
                          <p className="font-bold text-sm truncate">{p.question}</p>
                          <div className="h-1.5 bg-gray-100 rounded-full mt-1 overflow-hidden">
                            <div className="h-full bg-red-400 rounded-full" style={{ width: `${analytics.total_votes > 0 ? Math.round((p.total_votes / Math.max(...analytics.top_polls.map(x => x.total_votes))) * 100) : 0}%` }} />
                          </div>
                        </div>
                        <span className={`text-sm font-black ${p.is_active ? 'text-green-600' : 'text-gray-400'}`}>{p.total_votes} 票</span>
                      </div>
                    ))}
                    {analytics.top_polls.length === 0 && <p className="text-gray-400 text-sm">尚無投票資料</p>}
                  </div>
                </div>
                {analytics.votes_by_day.length > 0 && (
                  <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
                    <h2 className="text-xl font-black mb-4">近30日投票趨勢</h2>
                    <div className="flex items-end gap-1 h-24">
                      {(() => {
                        const max = Math.max(...analytics.votes_by_day.map(d => d.count), 1);
                        return analytics.votes_by_day.map(d => (
                          <div key={d.day} className="flex-1 flex flex-col items-center gap-1" title={`${d.day}: ${d.count}票`}>
                            <div className="w-full bg-red-400 rounded-t" style={{ height: `${(d.count / max) * 80}px`, minHeight: '2px' }} />
                          </div>
                        ));
                      })()}
                    </div>
                    <div className="flex justify-between text-[10px] text-gray-400 mt-1">
                      <span>{analytics.votes_by_day[0]?.day?.slice(5)}</span>
                      <span>{analytics.votes_by_day[analytics.votes_by_day.length - 1]?.day?.slice(5)}</span>
                    </div>
                  </div>
                )}

                {/* ── 內容類 ── */}
                <div className="grid md:grid-cols-2 gap-6">
                  {/* 文章分類分布 */}
                  {analytics.articles_by_category?.length > 0 && (
                    <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
                      <h2 className="text-lg font-black mb-4">📰 文章分類分布</h2>
                      <div className="space-y-2">
                        {(() => {
                          const total = analytics.articles_by_category.reduce((s, c) => s + c.count, 0);
                          const COLORS = ['bg-blue-400','bg-red-400','bg-green-400','bg-orange-400','bg-purple-400','bg-yellow-400','bg-pink-400','bg-teal-400'];
                          return analytics.articles_by_category.map((c, i) => (
                            <div key={c.category} className="flex items-center gap-2">
                              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${COLORS[i % COLORS.length]}`} />
                              <span className="text-xs font-bold text-gray-600 w-16 shrink-0">{c.category}</span>
                              <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                                <div className={`h-full rounded-full ${COLORS[i % COLORS.length]}`}
                                  style={{ width: `${total > 0 ? (c.count / total) * 100 : 0}%` }} />
                              </div>
                              <span className="text-xs font-black text-gray-700 w-8 text-right">{c.count}</span>
                              <span className="text-[10px] text-gray-400 w-8">{total > 0 ? Math.round((c.count / total) * 100) : 0}%</span>
                            </div>
                          ));
                        })()}
                      </div>
                    </div>
                  )}

                  {/* 近30日文章發布趨勢 */}
                  <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
                    <h2 className="text-lg font-black mb-4">📅 近30日文章發布趨勢</h2>
                    {analytics.articles_by_day?.length > 0 ? (
                      <>
                        <div className="flex items-end gap-1 h-20">
                          {(() => {
                            const max = Math.max(...analytics.articles_by_day.map(d => d.count), 1);
                            return analytics.articles_by_day.map(d => (
                              <div key={d.day} className="flex-1" title={`${d.day}: ${d.count}篇`}>
                                <div className="w-full bg-blue-400 rounded-t"
                                  style={{ height: `${(d.count / max) * 72}px`, minHeight: '3px' }} />
                              </div>
                            ));
                          })()}
                        </div>
                        <div className="flex justify-between text-[10px] text-gray-400 mt-1">
                          <span>{analytics.articles_by_day[0]?.day?.slice(5)}</span>
                          <span>{analytics.articles_by_day[analytics.articles_by_day.length - 1]?.day?.slice(5)}</span>
                        </div>
                        <p className="text-[11px] text-gray-400 mt-2">
                          共 <span className="font-black text-blue-600">{analytics.articles_by_day.reduce((s, d) => s + d.count, 0)}</span> 篇 / 近30日
                        </p>
                      </>
                    ) : (
                      <p className="text-gray-400 text-sm text-center py-6">近30日尚無文章發布</p>
                    )}
                  </div>
                </div>

                {/* ── 用戶類 ── */}
                <div className="grid md:grid-cols-2 gap-6">
                  {/* 用戶角色分布 */}
                  {analytics.users_by_role?.length > 0 && (
                    <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
                      <h2 className="text-lg font-black mb-4">👥 用戶角色分布</h2>
                      <div className="space-y-3">
                        {(() => {
                          const total = analytics.users_by_role.reduce((s, r) => s + r.count, 0);
                          const ROLE_STYLE: Record<string, { color: string; label: string }> = {
                            admin:  { color: 'bg-red-500',    label: '管理員' },
                            editor: { color: 'bg-blue-500',   label: '編輯' },
                            member: { color: 'bg-green-400',  label: '會員' },
                          };
                          return analytics.users_by_role.map(r => {
                            const s = ROLE_STYLE[r.role] ?? { color: 'bg-gray-400', label: r.role };
                            return (
                              <div key={r.role} className="flex items-center gap-3">
                                <span className={`w-3 h-3 rounded-full shrink-0 ${s.color}`} />
                                <span className="text-sm font-bold text-gray-600 w-14 shrink-0">{s.label}</span>
                                <div className="flex-1 h-2.5 bg-gray-100 rounded-full overflow-hidden">
                                  <div className={`h-full rounded-full ${s.color}`}
                                    style={{ width: `${total > 0 ? (r.count / total) * 100 : 0}%` }} />
                                </div>
                                <span className="text-sm font-black text-gray-800 w-6 text-right">{r.count}</span>
                                <span className="text-[10px] text-gray-400 w-8">{total > 0 ? Math.round((r.count / total) * 100) : 0}%</span>
                              </div>
                            );
                          });
                        })()}
                      </div>
                      <p className="text-xs text-gray-400 mt-4">總計 {analytics.users} 人</p>
                    </div>
                  )}

                  {/* 近8週會員成長 */}
                  <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
                    <h2 className="text-lg font-black mb-4">📈 近8週會員成長</h2>
                    {analytics.user_growth?.length > 0 ? (
                      <>
                        <div className="flex items-end gap-2 h-20">
                          {(() => {
                            const max = Math.max(...analytics.user_growth.map(d => d.count), 1);
                            return analytics.user_growth.map(d => (
                              <div key={d.week} className="flex-1 flex flex-col items-center gap-1" title={`${d.week}: ${d.count}人`}>
                                <span className="text-[9px] text-gray-400 font-bold">{d.count}</span>
                                <div className="w-full bg-purple-400 rounded-t"
                                  style={{ height: `${(d.count / max) * 60}px`, minHeight: '3px' }} />
                              </div>
                            ));
                          })()}
                        </div>
                        <div className="flex justify-between text-[10px] text-gray-400 mt-1">
                          {analytics.user_growth.map(d => (
                            <span key={d.week} className="flex-1 text-center">{d.week}</span>
                          ))}
                        </div>
                        <p className="text-[11px] text-gray-400 mt-2">
                          近8週共新增 <span className="font-black text-purple-600">{analytics.user_growth.reduce((s, d) => s + d.count, 0)}</span> 位會員
                        </p>
                      </>
                    ) : (
                      <p className="text-gray-400 text-sm text-center py-6">近期尚無新增會員</p>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center py-16 text-gray-400 font-bold">無法載入數據，請確認登入狀態</div>
            )}
          </div>
        )}
        {/* === 選手管理 === */}
        {adminTab === 'athletes' && (
          <div className="space-y-6">
            {/* 新增/編輯表單 */}
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
              <h2 className="text-2xl font-black mb-6">{editingAthleteId ? '✏️ 編輯選手' : '➕ 新增選手'}</h2>
              <form onSubmit={async e => {
                e.preventDefault();
                try {
                  if (editingAthleteId) {
                    await fetch(`${API_BASE}/api/v1/athletes/${editingAthleteId}`, {
                      method: 'PUT', credentials: 'include',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(athleteForm),
                    });
                    showMsg('✅ 選手已更新');
                    setEditingAthleteId(null);
                  } else {
                    await fetch(`${API_BASE}/api/v1/athletes`, {
                      method: 'POST', credentials: 'include',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(athleteForm),
                    });
                    showMsg('✅ 選手已新增');
                  }
                  setAthleteForm({ name: '', country: 'TW 台灣', event: '', pb: '', note: '', image_url: '', sort_order: 0 });
                  loadAthletes();
                } catch { showMsg('❌ 操作失敗'); }
              }} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <input required placeholder="選手姓名 *" value={athleteForm.name}
                    onChange={e => setAthleteForm(f => ({ ...f, name: e.target.value }))}
                    className="border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                  <input placeholder="國籍（如：TW 台灣）" value={athleteForm.country}
                    onChange={e => setAthleteForm(f => ({ ...f, country: e.target.value }))}
                    className="border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                </div>
                <input required placeholder="參賽項目 * （如：男子 100 公尺）" value={athleteForm.event}
                  onChange={e => setAthleteForm(f => ({ ...f, event: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                <div className="grid grid-cols-2 gap-4">
                  <input placeholder="個人最佳成績（如：10.03）" value={athleteForm.pb}
                    onChange={e => setAthleteForm(f => ({ ...f, pb: e.target.value }))}
                    className="border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                  <input placeholder="備註（如：亞運代表）" value={athleteForm.note}
                    onChange={e => setAthleteForm(f => ({ ...f, note: e.target.value }))}
                    className="border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                </div>
                <input placeholder="選手照片 URL" value={athleteForm.image_url}
                  onChange={e => setAthleteForm(f => ({ ...f, image_url: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                <div className="flex items-center gap-4">
                  <input type="number" placeholder="排序（數字小排前）" value={athleteForm.sort_order}
                    onChange={e => setAthleteForm(f => ({ ...f, sort_order: parseInt(e.target.value) || 0 }))}
                    className="w-40 border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-red-400" />
                  <button type="submit" className="flex-1 py-3 rounded-xl font-black text-white bg-red-600 hover:bg-red-700 transition">
                    {editingAthleteId ? '儲存更新' : '新增選手'}
                  </button>
                  {editingAthleteId && (
                    <button type="button" onClick={() => { setEditingAthleteId(null); setAthleteForm({ name: '', country: 'TW 台灣', event: '', pb: '', note: '', image_url: '', sort_order: 0 }); }}
                      className="px-6 py-3 rounded-xl font-bold text-gray-500 bg-gray-100 hover:bg-gray-200 transition">
                      取消
                    </button>
                  )}
                </div>
              </form>
            </div>

            {/* 選手列表 */}
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-black">選手列表（{athletes.length}）</h2>
                <button onClick={loadAthletes} className="text-sm font-bold text-gray-400 hover:text-red-600 transition">↻ 重新整理</button>
              </div>
              <div className="space-y-3">
                {athletes.map(a => (
                  <div key={a.id} className={`flex items-center gap-4 p-4 rounded-2xl border ${a.is_active ? 'border-gray-100 bg-gray-50' : 'border-gray-100 bg-gray-50 opacity-50'}`}>
                    {/* 照片 */}
                    <div className="w-14 h-14 rounded-xl overflow-hidden bg-gray-200 shrink-0">
                      {a.image_url ? (
                        <img src={a.image_url} alt={a.name} className="w-full h-full object-cover object-top" referrerPolicy="no-referrer"
                          onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-400 text-lg font-black">{a.name.slice(0, 1)}</div>
                      )}
                    </div>
                    {/* 資訊 */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-black text-gray-800">{a.name}</span>
                        <span className="text-xs text-gray-400">{a.country}</span>
                        {!a.is_active && <span className="text-[10px] bg-gray-200 text-gray-500 px-1.5 py-0.5 rounded font-bold">停用</span>}
                      </div>
                      <p className="text-xs text-gray-500 truncate">{a.event}</p>
                      <div className="flex items-center gap-3 mt-0.5">
                        {a.pb && <span className="text-xs font-black text-red-600">{a.pb}</span>}
                        {a.note && <span className="text-xs text-gray-400">{a.note}</span>}
                      </div>
                    </div>
                    {/* 操作 */}
                    <div className="flex flex-col gap-1 shrink-0">
                      <button onClick={() => {
                        setEditingAthleteId(a.id);
                        setAthleteForm({ name: a.name, country: a.country, event: a.event, pb: a.pb, note: a.note, image_url: a.image_url, sort_order: a.sort_order });
                      }} className="text-xs font-bold px-3 py-1 rounded-lg border border-blue-200 text-blue-500 hover:bg-blue-50 transition">✏️ 編輯</button>
                      <button onClick={async () => {
                        await fetch(`${API_BASE}/api/v1/athletes/${a.id}`, {
                          method: 'PUT', credentials: 'include',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ is_active: !a.is_active }),
                        });
                        loadAthletes();
                      }} className="text-xs font-bold px-3 py-1 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 transition">
                        {a.is_active ? '停用' : '啟用'}
                      </button>
                      <button onClick={async () => {
                        if (!confirm(`刪除「${a.name}」？`)) return;
                        await fetch(`${API_BASE}/api/v1/athletes/${a.id}`, { method: 'DELETE', credentials: 'include' });
                        loadAthletes();
                      }} className="text-xs font-bold px-3 py-1 rounded-lg border border-red-200 text-red-400 hover:bg-red-50 transition">🗑 刪除</button>
                    </div>
                  </div>
                ))}
                {athletes.length === 0 && <p className="text-gray-400 text-sm text-center py-8">尚無選手資料，請新增</p>}
              </div>
            </div>
          </div>
        )}

        {/* === 廣告管理 === */}
        {adminTab === 'ad' && (
          <div className="space-y-6">
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
              <h2 className="text-2xl font-black mb-6">{editingAdId ? '✏️ 編輯廣告' : '➕ 新增廣告版位'}</h2>
              <form onSubmit={async e => {
                e.preventDefault();
                try {
                  if (editingAdId) {
                    await updateAd(editingAdId, { ...adForm, is_active: true });
                    showMsg('✅ 廣告已更新');
                  } else {
                    await createAd({ ...adForm, is_active: true });
                    showMsg('✅ 廣告已建立');
                  }
                  setAdForm({ name: '', type: 'CPD', position: 'sidebar', image_url: '', link_url: '', client_name: '', ad_code: '', start_date: '', end_date: '' });
                  setEditingAdId(null);
                  loadAds();
                } catch { showMsg('❌ 操作失敗，請確認登入狀態'); }
              }} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-black text-gray-500 mb-1">廣告名稱 *</label>
                    <input value={adForm.name} onChange={e => setAdForm(p => ({...p, name: e.target.value}))} required
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" placeholder="例：首頁側欄 Banner" />
                  </div>
                  <div>
                    <label className="block text-xs font-black text-gray-500 mb-1">廣告主</label>
                    <input value={adForm.client_name} onChange={e => setAdForm(p => ({...p, client_name: e.target.value}))}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" placeholder="廣告主名稱" />
                  </div>
                  <div>
                    <label className="block text-xs font-black text-gray-500 mb-1">廣告類型 *</label>
                    <select value={adForm.type} onChange={e => setAdForm(p => ({...p, type: e.target.value as 'CPD'|'CPM'}))}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm">
                      <option value="CPD">CPD（圖片廣告）</option>
                      <option value="CPM">CPM（程式碼，如 Google AdSense）</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-black text-gray-500 mb-1">版位 *</label>
                    <select value={adForm.position} onChange={e => setAdForm(p => ({...p, position: e.target.value}))}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm">
                      <option value="sidebar">sidebar（首頁側欄）</option>
                      <option value="cpbl_header">cpbl_header（CPBL 頁橫幅）</option>
                      <option value="npb_header">npb_header（NPB 頁橫幅）</option>
                      <option value="banner">banner（頁首橫幅）</option>
                      <option value="article">article（文章頁）</option>
                    </select>
                  </div>
                  {adForm.type === 'CPD' && (
                    <>
                      <div>
                        <label className="block text-xs font-black text-gray-500 mb-1">圖片網址</label>
                        <input value={adForm.image_url} onChange={e => setAdForm(p => ({...p, image_url: e.target.value}))}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" placeholder="https://..." />
                      </div>
                      <div>
                        <label className="block text-xs font-black text-gray-500 mb-1">點擊連結</label>
                        <input value={adForm.link_url} onChange={e => setAdForm(p => ({...p, link_url: e.target.value}))}
                          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" placeholder="https://..." />
                      </div>
                    </>
                  )}
                  <div>
                    <label className="block text-xs font-black text-gray-500 mb-1">開始日期</label>
                    <input type="date" value={adForm.start_date} onChange={e => setAdForm(p => ({...p, start_date: e.target.value}))}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-black text-gray-500 mb-1">結束日期</label>
                    <input type="date" value={adForm.end_date} onChange={e => setAdForm(p => ({...p, end_date: e.target.value}))}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" />
                  </div>
                </div>
                {adForm.type === 'CPM' && (
                  <div>
                    <label className="block text-xs font-black text-gray-500 mb-1">廣告程式碼（HTML）</label>
                    <textarea value={adForm.ad_code} onChange={e => setAdForm(p => ({...p, ad_code: e.target.value}))} rows={4}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm font-mono" placeholder="貼上 Google AdSense 或其他廣告程式碼..." />
                  </div>
                )}
                <div className="flex gap-3">
                  <button type="submit" className="px-6 py-2 bg-gray-800 text-white rounded-xl font-bold text-sm hover:bg-gray-900 transition">
                    {editingAdId ? '更新廣告' : '建立廣告'}
                  </button>
                  {editingAdId && (
                    <button type="button" onClick={() => { setEditingAdId(null); setAdForm({ name: '', type: 'CPD', position: 'sidebar', image_url: '', link_url: '', client_name: '', ad_code: '', start_date: '', end_date: '' }); }}
                      className="px-6 py-2 bg-white border border-gray-200 text-gray-500 rounded-xl font-bold text-sm hover:border-red-400 hover:text-red-500 transition">
                      取消
                    </button>
                  )}
                </div>
              </form>
            </div>

            <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
              <h2 className="text-xl font-black mb-4">現有廣告版位</h2>
              {ads.length === 0 ? (
                <p className="text-gray-400 text-sm font-bold text-center py-8">尚無廣告版位，請新增第一筆</p>
              ) : (
                <div className="space-y-3">
                  {ads.map(ad => (
                    <div key={ad.id} className="flex items-center justify-between p-4 rounded-xl border border-gray-100 hover:bg-gray-50">
                      <div className="flex items-center gap-3">
                        <span className={`w-2 h-2 rounded-full ${ad.is_active ? 'bg-green-500' : 'bg-gray-300'}`} />
                        <div>
                          <p className="font-black text-sm text-gray-800">{ad.name}</p>
                          <p className="text-xs text-gray-400">{ad.position} · {ad.type} {ad.client_name ? `· ${ad.client_name}` : ''}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={async () => { await updateAd(ad.id, { is_active: !ad.is_active }); loadAds(); }}
                          className={`text-xs font-bold px-3 py-1 rounded-lg border transition ${ad.is_active ? 'text-red-500 border-red-200 hover:bg-red-50' : 'text-green-600 border-green-200 hover:bg-green-50'}`}>
                          {ad.is_active ? '停用' : '啟用'}
                        </button>
                        <button onClick={() => {
                          setEditingAdId(ad.id);
                          setAdForm({ name: ad.name, type: ad.type as 'CPD'|'CPM', position: ad.position, image_url: ad.image_url || '', link_url: ad.link_url || '', client_name: ad.client_name || '', ad_code: ad.ad_code || '', start_date: ad.start_date || '', end_date: ad.end_date || '' });
                        }} className="text-xs font-bold px-3 py-1 rounded-lg border border-gray-200 hover:border-gray-400 transition">
                          編輯
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* === 限時動態管理 === */}
        {adminTab === 'stories' && (
          <div className="space-y-6">
            {/* 影片上傳 + 裁切區 */}
            <VideoUploadTrimmer
              onVideoReady={(url) => { copyUrl(url); showMsg(`✅ 已複製網址：${url}`); }}
              uploadedVideos={uploadedVideos}
              setUploadedVideos={setUploadedVideos}
              uploadingVideo={uploadingVideo}
              setUploadingVideo={setUploadingVideo}
              videoDragOver={videoDragOver}
              setVideoDragOver={setVideoDragOver}
              copiedUrl={copiedUrl}
              copyUrl={copyUrl}
              uploadVideo={uploadVideo}
              showMsg={showMsg}
            />

            {/* ═══ 精華 Story Cards 管理 ═══ */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-black">精華卡片（首頁 Stories）</h3>
                <button
                  onClick={() => { setEditingCard({ ...BLANK_CARD }); setShowStoryCardForm(true); }}
                  className="bg-red-600 text-white text-sm font-bold px-4 py-2 rounded-full hover:bg-red-700 transition"
                >
                  + 新增卡片
                </button>
              </div>
              <p className="text-xs text-gray-400 mb-4">可上傳精華影片或圖片，將會顯示在首頁的 Stories 橫向卡片列，點擊後以全螢幕 Reels 模式播放。</p>

              {/* Story Card Form Modal */}
              {showStoryCardForm && editingCard && (() => {
                const form = editingCard;
                const setF = (u: Partial<StoryCard>) => setEditingCard(prev => ({ ...prev, ...u }));
                return (
                  <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-8">
                      <div className="flex items-center justify-between mb-6">
                        <h2 className="text-xl font-black">{form.id ? '編輯精華卡片' : '新增精華卡片'}</h2>
                        <button onClick={() => { setShowStoryCardForm(false); setEditingCard(null); }} className="text-gray-400 hover:text-red-500 font-black text-lg">✕</button>
                      </div>
                      <div className="space-y-4">
                        <div>
                          <label className="text-xs font-bold text-gray-500 block mb-1">標題 *</label>
                          <input value={form.title ?? ''} onChange={e => setF({ title: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" placeholder="Thursday's Recap" />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-gray-500 block mb-1">封面圖片 *</label>
                          <div className="flex gap-2">
                            <input value={form.image_url ?? ''} onChange={e => setF({ image_url: e.target.value })} className="flex-1 border rounded-xl px-3 py-2 text-sm" placeholder="貼上網址或上傳圖片" />
                            <label className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border-2 border-dashed cursor-pointer text-sm font-bold transition whitespace-nowrap ${cardImgUploading ? 'border-gray-200 text-gray-300' : 'border-gray-300 text-gray-500 hover:border-red-400 hover:text-red-500'}`}>
                              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
                              {cardImgUploading ? '上傳中...' : '上傳'}
                              <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" className="hidden" disabled={cardImgUploading}
                                onChange={async e => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  setCardImgUploading(true);
                                  try {
                                    const url = await uploadCoverImage(file);
                                    setF({ image_url: url });
                                    showMsg('✅ 圖片上傳成功');
                                  } catch { showMsg('❌ 圖片上傳失敗'); }
                                  finally { setCardImgUploading(false); e.target.value = ''; }
                                }} />
                            </label>
                          </div>
                          {form.image_url && (
                            <img src={form.image_url} alt="preview" className="mt-2 w-32 h-44 object-cover rounded-xl border" />
                          )}
                        </div>
                        <div>
                          <label className="text-xs font-bold text-gray-500 block mb-1">影片（選填，若填入將以影片播放）</label>
                          <div className="flex gap-2">
                            <input value={form.video_url ?? ''} onChange={e => {
                              const url = e.target.value;
                              setF({ video_url: url });
                              const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
                              if (ytMatch) {
                                setEditingCard(prev => ({
                                  ...prev,
                                  video_url: url,
                                  ...(!prev?.image_url ? { image_url: `https://img.youtube.com/vi/${ytMatch[1]}/hqdefault.jpg` } : {}),
                                }));
                              }
                            }} className="flex-1 border rounded-xl px-3 py-2 text-sm" placeholder="貼上 YouTube 或影片網址" />
                            <label className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border-2 border-dashed cursor-pointer text-sm font-bold transition whitespace-nowrap ${cardVidUploading ? 'border-gray-200 text-gray-300' : 'border-gray-300 text-gray-500 hover:border-red-400 hover:text-red-500'}`}>
                              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
                              {cardVidUploading ? '上傳中...' : '上傳'}
                              <input type="file" accept="video/mp4,video/webm,video/mov" className="hidden" disabled={cardVidUploading}
                                onChange={async e => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  setCardVidUploading(true);
                                  try {
                                    const token = localStorage.getItem('authToken');
                                    const authHeader = token ? { Authorization: `Bearer ${token}` } : {} as Record<string, string>;
                                    const signRes = await fetch(`${API_BASE}/api/v1/stories/sign-upload`, { credentials: 'include', headers: authHeader });
                                    if (!signRes.ok) throw new Error('簽名取得失敗');
                                    const { timestamp, signature, folder, cloud_name, api_key } = await signRes.json();
                                    const fd = new FormData();
                                    fd.append('file', file);
                                    fd.append('timestamp', String(timestamp));
                                    fd.append('signature', signature);
                                    fd.append('folder', folder);
                                    fd.append('api_key', api_key);
                                    const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${cloud_name}/video/upload`, { method: 'POST', body: fd });
                                    if (!uploadRes.ok) throw new Error('上傳失敗');
                                    const data = await uploadRes.json();
                                    const thumbUrl = data.secure_url.replace(/\.\w+$/, '.jpg');
                                    setEditingCard(prev => ({
                                      ...prev,
                                      video_url: data.secure_url,
                                      duration_ms: Math.round((data.duration ?? 6) * 1000),
                                      ...(!prev?.image_url ? { image_url: thumbUrl } : {}),
                                    }));
                                    showMsg('✅ 影片上傳成功');
                                  } catch (err: unknown) { showMsg(`❌ 影片上傳失敗：${err instanceof Error ? err.message : '請稍後再試'}`); }
                                  finally { setCardVidUploading(false); e.target.value = ''; }
                                }} />
                            </label>
                          </div>
                          {form.video_url && (() => {
                            const ytMatch = form.video_url!.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
                            return ytMatch ? (
                              <iframe src={`https://www.youtube.com/embed/${ytMatch[1]}`} className="mt-2 w-full h-56 rounded-xl border" allow="autoplay; encrypted-media" allowFullScreen />
                            ) : (
                              <video src={form.video_url} className="mt-2 w-full max-h-40 rounded-xl border object-cover" controls muted />
                            );
                          })()}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs font-bold text-gray-500 block mb-1">分類</label>
                            <select value={form.category ?? ''} onChange={e => setF({ category: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm">
                              <option value="">無</option>
                              <option value="CPBL">⚾ CPBL</option>
                              <option value="MLB">⚾ MLB</option>
                              <option value="NPB">⚾ NPB</option>
                              <option value="NBA">🏀 NBA</option>
                              <option value="PLG">🏀 PLG</option>
                              <option value="TPBL">🏀 TPBL</option>
                              <option value="足球">⚽ 足球</option>
                              <option value="田徑">🏃 田徑</option>
                              <option value="其他">🏅 其他</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-xs font-bold text-gray-500 block mb-1">排序（小 → 前）</label>
                            <input type="number" value={form.sort_order ?? 0} onChange={e => setF({ sort_order: +e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" />
                          </div>
                        </div>
                        <div>
                          <label className="text-xs font-bold text-gray-500 block mb-1">發佈日期（可設定過去日期以新增歷史內容）</label>
                          <input type="datetime-local" value={form.published_at ? new Date(form.published_at).toISOString().slice(0, 16) : ''} onChange={e => setF({ published_at: e.target.value ? new Date(e.target.value).toISOString() : undefined })} className="w-full border rounded-xl px-3 py-2 text-sm" />
                          <p className="text-[10px] text-gray-400 mt-1">留空則使用建立時間</p>
                        </div>
                        <div>
                          <label className="text-xs font-bold text-gray-500 block mb-1">連結網址（選填，Reels 內的「查看更多」按鈕）</label>
                          <input value={form.link_url ?? ''} onChange={e => setF({ link_url: e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" placeholder="/article/xxx 或 https://..." />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-gray-500 block mb-1">顯示時長（毫秒，圖片用，預設 6000）</label>
                          <input type="number" value={form.duration_ms ?? 6000} onChange={e => setF({ duration_ms: +e.target.value })} className="w-full border rounded-xl px-3 py-2 text-sm" />
                        </div>
                        <div className="flex items-center justify-end gap-3 mt-4">
                          {(!form.title?.trim() || !form.image_url?.trim()) && (
                            <span className="text-xs text-red-400">
                              {!form.title?.trim() ? '請填寫標題' : '請填寫或上傳封面圖片'}
                            </span>
                          )}
                          <button onClick={() => { setShowStoryCardForm(false); setEditingCard(null); }} className="px-4 py-2 text-sm font-bold text-gray-500 hover:text-gray-700">取消</button>
                          <button
                            onClick={() => saveStoryCard(form)}
                            disabled={!form.title?.trim() || !form.image_url?.trim()}
                            className="bg-red-600 text-white text-sm font-bold px-6 py-2 rounded-full hover:bg-red-700 transition disabled:opacity-40"
                          >
                            儲存
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Card list */}
              {storyCardsLoading ? (
                <div className="text-center text-gray-400 text-sm py-6">載入中...</div>
              ) : storyCards.length === 0 ? (
                <div className="text-center text-gray-400 text-sm py-6">尚無精華卡片，請新增第一張</div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {storyCards.map(card => (
                    <div key={card.id} className={`relative rounded-xl overflow-hidden border ${card.is_active ? 'border-gray-200' : 'border-red-300 opacity-60'} group`}>
                      <div className="aspect-[3/4] relative">
                        <img src={card.image_url} alt={card.title} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                        {card.video_url && (
                          <span className="absolute top-2 left-2 bg-black/50 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">影片</span>
                        )}
                        {card.category && (
                          <span className="absolute top-2 right-2 bg-red-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">{card.category}</span>
                        )}
                        <div className="absolute bottom-0 left-0 right-0 p-2">
                          <p className="text-white text-xs font-bold line-clamp-2 leading-snug">{card.title}</p>
                          <p className="text-white/60 text-[9px] mt-0.5">
                            {new Date(card.published_at || card.created_at).toLocaleDateString('zh-TW', { month: 'short', day: 'numeric', year: 'numeric' })}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between p-2 bg-white">
                        <button
                          onClick={() => toggleStoryCardActive(card)}
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${card.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}
                        >
                          {card.is_active ? '啟用中' : '已停用'}
                        </button>
                        <div className="flex gap-1">
                          <button
                            onClick={() => { setEditingCard(card); setShowStoryCardForm(true); }}
                            className="text-[10px] font-bold text-blue-600 hover:underline"
                          >
                            編輯
                          </button>
                          <button
                            onClick={() => removeStoryCard(card.id)}
                            className="text-[10px] font-bold text-red-500 hover:underline"
                          >
                            刪除
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Modal: 新增/編輯 Story */}
            {showStoryForm && (
              <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-3xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-8">
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-xl font-black">{editingStory?.id ? '✏️ 編輯限時動態' : '➕ 新增限時動態'}</h2>
                    <button onClick={() => { setShowStoryForm(false); setEditingStory(null); }} className="text-gray-400 hover:text-red-500 font-black text-lg">✕</button>
                  </div>
                  {(() => {
                    const form = editingStory ?? { ...BLANK_STORY };
                    const setForm = (updater: (f: typeof BLANK_STORY) => typeof BLANK_STORY) =>
                      setEditingStory(prev => updater(prev ?? BLANK_STORY));
                    return (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-black text-gray-500 mb-1">主隊全名</label>
                            <input value={form.home_team} onChange={e => setForm(f => ({ ...f, home_team: e.target.value }))}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" placeholder="富邦悍將" />
                          </div>
                          <div>
                            <label className="block text-xs font-black text-gray-500 mb-1">客隊全名</label>
                            <input value={form.away_team} onChange={e => setForm(f => ({ ...f, away_team: e.target.value }))}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" placeholder="樂天桃猿" />
                          </div>
                          <div>
                            <label className="block text-xs font-black text-gray-500 mb-1">主隊縮寫</label>
                            <input value={form.home_abbr} onChange={e => setForm(f => ({ ...f, home_abbr: e.target.value }))}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" placeholder="FUB" />
                          </div>
                          <div>
                            <label className="block text-xs font-black text-gray-500 mb-1">客隊縮寫</label>
                            <input value={form.away_abbr} onChange={e => setForm(f => ({ ...f, away_abbr: e.target.value }))}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" placeholder="RAK" />
                          </div>
                          <div>
                            <label className="block text-xs font-black text-gray-500 mb-1">主隊顏色</label>
                            <div className="flex items-center gap-2">
                              <input type="color" value={form.home_color} onChange={e => setForm(f => ({ ...f, home_color: e.target.value }))}
                                className="w-10 h-10 rounded-lg border border-gray-200 cursor-pointer" />
                              <input value={form.home_color} onChange={e => setForm(f => ({ ...f, home_color: e.target.value }))}
                                className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm font-mono" />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-black text-gray-500 mb-1">客隊顏色</label>
                            <div className="flex items-center gap-2">
                              <input type="color" value={form.away_color} onChange={e => setForm(f => ({ ...f, away_color: e.target.value }))}
                                className="w-10 h-10 rounded-lg border border-gray-200 cursor-pointer" />
                              <input value={form.away_color} onChange={e => setForm(f => ({ ...f, away_color: e.target.value }))}
                                className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm font-mono" />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-black text-gray-500 mb-1">聯盟</label>
                            <select value={form.league} onChange={e => setForm(f => ({ ...f, league: e.target.value }))}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm">
                              <option value="CPBL">⚾ CPBL 中華職棒</option>
                              <option value="NPB">⚾ NPB 日本職棒</option>
                              <option value="NPB2">⚾ NPB 二軍</option>
                              <option value="MLB">⚾ MLB 美國職棒</option>
                              <option value="WBC">⚾ WBC 世界棒球經典賽</option>
                              <option value="NBA">🏀 NBA 美國職籃</option>
                              <option value="PLG">🏀 PLG 職籃聯盟</option>
                              <option value="TPBL">🏀 TPBL 台灣職籃</option>
                              <option value="籃球">🏀 籃球</option>
                              <option value="足球">⚽ 足球</option>
                              <option value="其他">🏅 其他</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-black text-gray-500 mb-1">排序</label>
                            <input type="number" value={form.sort_order} onChange={e => setForm(f => ({ ...f, sort_order: Number(e.target.value) }))}
                              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" />
                          </div>
                        </div>
                        <div className="flex items-center gap-6">
                          <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
                            <input type="checkbox" checked={form.is_live} onChange={e => setForm(f => ({ ...f, is_live: e.target.checked }))} className="w-4 h-4" />
                            🔴 直播中
                          </label>
                          <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
                            <input type="checkbox" checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} className="w-4 h-4" />
                            ✅ 顯示中
                          </label>
                        </div>

                        {/* Clips */}
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <h3 className="font-black text-sm text-gray-700">Clips（畫格）</h3>
                            <button type="button" onClick={() => setForm(f => ({ ...f, clips: [...f.clips, { ...BLANK_CLIP, clip_order: f.clips.length }] }))}
                              className="text-xs font-bold text-blue-600 hover:text-blue-800 border border-blue-200 px-3 py-1 rounded-lg">
                              ＋ 新增 Clip
                            </button>
                          </div>
                          <div className="space-y-4">
                            {form.clips.map((clip, idx) => (
                              <div key={idx} className="border border-gray-200 rounded-2xl p-4 space-y-3 bg-gray-50">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-black text-gray-500">Clip {idx + 1}</span>
                                  <button type="button" onClick={() => setForm(f => ({ ...f, clips: f.clips.filter((_, i) => i !== idx) }))}
                                    className="text-xs text-red-400 hover:text-red-600 font-bold">✕ 刪除</button>
                                </div>
                                <div>
                                  <label className="block text-xs font-black text-gray-500 mb-1">🎬 影片</label>
                                  <div className="flex gap-2">
                                    <input value={clip.video_url}
                                      onChange={e => setForm(f => ({ ...f, clips: f.clips.map((c, i) => i === idx ? { ...c, video_url: e.target.value } : c) }))}
                                      className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm font-mono" placeholder="貼上網址或上傳影片" />
                                    <label className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border-2 border-dashed cursor-pointer text-sm font-bold transition whitespace-nowrap ${clipUploading[`vid-${idx}`] ? 'border-gray-200 text-gray-300' : 'border-gray-300 text-gray-500 hover:border-red-400 hover:text-red-500'}`}>
                                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
                                      {clipUploading[`vid-${idx}`] ? '上傳中...' : '上傳'}
                                      <input type="file" accept="video/mp4,video/webm,video/mov" className="hidden" disabled={!!clipUploading[`vid-${idx}`]}
                                        onChange={async e => {
                                          const file = e.target.files?.[0];
                                          if (!file) return;
                                          setClipUploading(prev => ({ ...prev, [`vid-${idx}`]: true }));
                                          try {
                                            const token = localStorage.getItem('authToken');
                                            const authHeader = token ? { Authorization: `Bearer ${token}` } : {} as Record<string, string>;
                                            const signRes = await fetch(`${API_BASE}/api/v1/stories/sign-upload`, { credentials: 'include', headers: authHeader });
                                            if (!signRes.ok) throw new Error('簽名取得失敗');
                                            const { timestamp, signature, folder, cloud_name, api_key } = await signRes.json();
                                            const fd = new FormData();
                                            fd.append('file', file);
                                            fd.append('timestamp', String(timestamp));
                                            fd.append('signature', signature);
                                            fd.append('folder', folder);
                                            fd.append('api_key', api_key);
                                            const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${cloud_name}/video/upload`, { method: 'POST', body: fd });
                                            if (!uploadRes.ok) throw new Error('上傳失敗');
                                            const data = await uploadRes.json();
                                            setForm(f => ({ ...f, clips: f.clips.map((c, i) => i === idx ? { ...c, video_url: data.secure_url, duration_ms: Math.round((data.duration ?? 6) * 1000) } : c) }));
                                            showMsg('✅ 影片上傳成功');
                                          } catch (err: unknown) { showMsg(`❌ 影片上傳失敗：${err instanceof Error ? err.message : '請稍後再試'}`); }
                                          finally { setClipUploading(prev => ({ ...prev, [`vid-${idx}`]: false })); e.target.value = ''; }
                                        }} />
                                    </label>
                                  </div>
                                  {clip.video_url && (
                                    <video src={clip.video_url} className="mt-2 w-full h-32 object-cover rounded-xl bg-black" controls />
                                  )}
                                </div>
                                <div>
                                  <label className="block text-xs font-black text-gray-500 mb-1">🖼️ 背景圖片（沒有影片時顯示，或作為影片封面）</label>
                                  <div className="flex gap-2">
                                    <input value={clip.background_image_url}
                                      onChange={e => setForm(f => ({ ...f, clips: f.clips.map((c, i) => i === idx ? { ...c, background_image_url: e.target.value } : c) }))}
                                      className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm" placeholder="貼上網址或上傳圖片" />
                                    <label className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border-2 border-dashed cursor-pointer text-sm font-bold transition whitespace-nowrap ${clipUploading[`img-${idx}`] ? 'border-gray-200 text-gray-300' : 'border-gray-300 text-gray-500 hover:border-red-400 hover:text-red-500'}`}>
                                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
                                      {clipUploading[`img-${idx}`] ? '上傳中...' : '上傳'}
                                      <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" className="hidden" disabled={!!clipUploading[`img-${idx}`]}
                                        onChange={async e => {
                                          const file = e.target.files?.[0];
                                          if (!file) return;
                                          setClipUploading(prev => ({ ...prev, [`img-${idx}`]: true }));
                                          try {
                                            const url = await uploadCoverImage(file);
                                            setForm(f => ({ ...f, clips: f.clips.map((c, i) => i === idx ? { ...c, background_image_url: url } : c) }));
                                            showMsg('✅ 圖片上傳成功');
                                          } catch { showMsg('❌ 圖片上傳失敗'); }
                                          finally { setClipUploading(prev => ({ ...prev, [`img-${idx}`]: false })); e.target.value = ''; }
                                        }} />
                                    </label>
                                  </div>
                                  {clip.background_image_url && (
                                    <img src={clip.background_image_url} alt="" className="mt-2 w-full h-24 object-cover rounded-xl bg-gray-100" />
                                  )}
                                  {!clip.video_url && !clip.background_image_url && (
                                    <p className="text-[10px] text-orange-500 font-bold mt-1">⚠ 影片或背景圖至少需填一個</p>
                                  )}
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="block text-xs font-black text-gray-500 mb-1">比分</label>
                                    <input value={clip.score}
                                      onChange={e => setForm(f => ({ ...f, clips: f.clips.map((c, i) => i === idx ? { ...c, score: e.target.value } : c) }))}
                                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" placeholder="3-1" />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-black text-gray-500 mb-1">局況</label>
                                    <input value={clip.situation}
                                      onChange={e => setForm(f => ({ ...f, clips: f.clips.map((c, i) => i === idx ? { ...c, situation: e.target.value } : c) }))}
                                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" placeholder="7局上，滿壘" />
                                  </div>
                                </div>
                                <div>
                                  <label className="block text-xs font-black text-gray-500 mb-1">關鍵事件</label>
                                  <input value={clip.key_play}
                                    onChange={e => setForm(f => ({ ...f, clips: f.clips.map((c, i) => i === idx ? { ...c, key_play: e.target.value } : c) }))}
                                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" placeholder="陳傑憲 3 分砲" />
                                </div>
                                <div>
                                  <label className="block text-xs font-black text-gray-500 mb-1">AI 分析（選填）</label>
                                  <textarea value={clip.ai_insight}
                                    onChange={e => setForm(f => ({ ...f, clips: f.clips.map((c, i) => i === idx ? { ...c, ai_insight: e.target.value } : c) }))}
                                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" rows={2} placeholder="AI 見解..." />
                                </div>
                                <div>
                                  <label className="block text-xs font-black text-gray-500 mb-1">顯示時長 (ms)</label>
                                  <input type="number" value={clip.duration_ms}
                                    onChange={e => setForm(f => ({ ...f, clips: f.clips.map((c, i) => i === idx ? { ...c, duration_ms: Number(e.target.value) } : c) }))}
                                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="flex gap-3 pt-2">
                          <button onClick={() => saveStory(form)}
                            className="flex-1 py-3 bg-gray-800 text-white rounded-xl font-black hover:bg-gray-900 transition">
                            {form.id ? '更新' : '建立'}
                          </button>
                          <button onClick={() => { setShowStoryForm(false); setEditingStory(null); }}
                            className="px-6 py-3 border border-gray-200 text-gray-500 rounded-xl font-bold hover:border-red-300 hover:text-red-500 transition">
                            取消
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-black">🎬 限時動態管理</h2>
                <button onClick={() => { setEditingStory({ ...BLANK_STORY }); setShowStoryForm(true); }}
                  className="px-5 py-2 bg-gray-800 text-white rounded-xl font-bold text-sm hover:bg-gray-900 transition">
                  ＋ 新增動態
                </button>
              </div>
              {storiesLoading ? (
                <p className="text-gray-400 text-sm font-bold text-center py-8">載入中...</p>
              ) : stories.length === 0 ? (
                <p className="text-gray-400 text-sm font-bold text-center py-8">尚無限時動態，請新增第一筆</p>
              ) : (
                <div className="space-y-5">
                  {(stories as unknown as (typeof BLANK_STORY & { id: number; clips: (typeof BLANK_CLIP & { id?: number })[] })[]).map(story => (
                    <div key={story.id} className="rounded-2xl border border-gray-100 overflow-hidden">
                      {/* Story header */}
                      <div className="flex items-center justify-between px-5 py-3 bg-gray-50 border-b border-gray-100">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-full flex items-center justify-center text-white text-[9px] font-black shadow"
                            style={{ background: `linear-gradient(135deg, ${story.home_color}, ${story.away_color})` }}>
                            {story.home_abbr}
                          </div>
                          <div>
                            <p className="font-black text-sm text-gray-800 flex items-center gap-2 flex-wrap">
                              {story.home_team} vs {story.away_team}
                              {story.is_live && <span className="text-[10px] bg-red-500 text-white px-2 py-0.5 rounded-full animate-pulse">🔴 LIVE</span>}
                              {!story.is_active && <span className="text-[10px] bg-gray-300 text-gray-600 px-2 py-0.5 rounded-full">停用</span>}
                            </p>
                            <p className="text-xs text-gray-400 mt-0.5">
                              {({'CPBL':'⚾','NPB':'⚾','NPB2':'⚾','MLB':'⚾','WBC':'⚾','NBA':'🏀','PLG':'🏀','TPBL':'🏀','籃球':'🏀','足球':'⚽'} as Record<string,string>)[story.league] ?? '🏅'} {story.league} · {story.home_abbr} vs {story.away_abbr} · {story.clips.length} clips
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button onClick={() => {
                            const firstClip = story.clips[0];
                            const imgUrl = firstClip?.background_image_url || (firstClip?.video_url ? firstClip.video_url.replace(/\.\w+$/, '.jpg') : '');
                            setEditingCard({
                              ...BLANK_CARD,
                              title: `${story.home_team} vs ${story.away_team}`,
                              image_url: imgUrl,
                              video_url: firstClip?.video_url || '',
                              category: story.league,
                              duration_ms: firstClip?.duration_ms || 6000,
                            });
                            setShowStoryCardForm(true);
                            showMsg('已帶入限時動態資料，請確認後儲存');
                          }}
                            className="text-xs font-bold px-3 py-1.5 rounded-lg border border-purple-200 text-purple-500 hover:bg-purple-50 hover:border-purple-400 transition">
                            ⭐ 加入精選
                          </button>
                          <button onClick={() => { setEditingStory({ ...story }); setShowStoryForm(true); }}
                            className="text-xs font-bold px-3 py-1.5 rounded-lg border border-gray-200 hover:border-gray-400 transition">
                            ✏️ 編輯
                          </button>
                          <button onClick={() => deleteStory(story.id)}
                            className="text-xs font-bold px-3 py-1.5 rounded-lg border border-red-200 text-red-400 hover:bg-red-50 transition">
                            🗑️ 刪除
                          </button>
                        </div>
                      </div>
                      {/* Clips grid */}
                      <div className="p-4">
                        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
                          {story.clips.map((clip, ci) => (
                            <div
                              key={ci}
                              className="aspect-[9/16] rounded-xl overflow-hidden bg-gray-100 relative group cursor-pointer border-2 border-transparent hover:border-red-400 transition"
                              onClick={() => { setEditingStory({ ...story }); setShowStoryForm(true); }}
                            >
                              {clip.video_url ? (
                                <video src={clip.video_url} className="w-full h-full object-cover" muted preload="metadata" />
                              ) : clip.background_image_url ? (
                                <img src={clip.background_image_url} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-gray-300">
                                  <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0022.5 18.75V5.25A2.25 2.25 0 0020.25 3H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z" /></svg>
                                </div>
                              )}
                              {/* Overlay info */}
                              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20 flex flex-col justify-between p-2">
                                <div className="flex items-center justify-between">
                                  <span className="bg-black/50 text-white text-[9px] font-black px-1.5 py-0.5 rounded">#{ci + 1}</span>
                                  {clip.video_url && (
                                    <span className="bg-red-500/80 text-white text-[8px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5">
                                      <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                                      影片
                                    </span>
                                  )}
                                </div>
                                <div>
                                  {clip.score && <p className="text-white text-xs font-black">{clip.score}</p>}
                                  {clip.key_play && <p className="text-white/80 text-[9px] font-bold leading-tight line-clamp-2">{clip.key_play}</p>}
                                </div>
                              </div>
                              {/* Hover edit overlay */}
                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                                <span className="bg-white text-gray-800 text-xs font-bold px-3 py-1.5 rounded-full shadow">✏️ 編輯</span>
                              </div>
                            </div>
                          ))}
                          {/* Add new clip placeholder */}
                          <button
                            onClick={() => { setEditingStory({ ...story }); setShowStoryForm(true); }}
                            className="aspect-[9/16] rounded-xl border-2 border-dashed border-gray-200 hover:border-red-400 bg-gray-50 hover:bg-red-50 transition flex flex-col items-center justify-center gap-2 group"
                          >
                            <div className="w-10 h-10 rounded-full bg-gray-200 group-hover:bg-red-100 flex items-center justify-center transition">
                              <svg className="w-5 h-5 text-gray-400 group-hover:text-red-500 transition" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
                            </div>
                            <span className="text-[10px] font-bold text-gray-400 group-hover:text-red-500 transition">新增 Clip</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* === 影片管理 === */}
        {adminTab === 'videos' && (
          <VideoManagerTab showMsg={showMsg} />
        )}

      </div>
    </main>
  );
}

// ─── NPB 比賽 ID 查詢面板 ────────────────────────────────────────────────────
function NpbGameIdLookup() {
  const todayStr = new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD
  const [date, setDate] = React.useState(todayStr);
  const [games, setGames] = React.useState<NpbGameIdEntry[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [copied, setCopied] = React.useState<string | null>(null);
  const [show, setShow] = React.useState(false);

  const copy = (val: string | number | null, label: string) => {
    if (val == null) return;
    navigator.clipboard.writeText(String(val));
    setCopied(label);
    setTimeout(() => setCopied(null), 1500);
  };

  const lookup = async () => {
    setLoading(true);
    try {
      const res = await getNpbGameIds(date);
      setGames(res.games);
    } catch { setGames([]); }
    finally { setLoading(false); }
  };

  const statusBadge = (s: string) => {
    if (s === 'live')  return <span className="text-[10px] bg-yellow-100 text-yellow-700 px-1 rounded font-bold">直播</span>;
    if (s === 'final') return <span className="text-[10px] bg-gray-100 text-gray-500 px-1 rounded">完賽</span>;
    return <span className="text-[10px] bg-blue-50 text-blue-400 px-1 rounded">預定</span>;
  };

  return (
    <div className="mx-4 mb-3 border border-dashed border-gray-200 rounded-2xl p-4">
      <button onClick={() => setShow(v => !v)} className="flex items-center gap-2 text-sm font-bold text-gray-700 w-full">
        <span className="text-base">🔍</span> NPB 比賽 ID 查詢
        <span className="ml-auto text-xs text-gray-400">{show ? '收起' : '展開'}</span>
      </button>

      {show && (
        <div className="mt-3 space-y-3">
          <div className="flex gap-2 items-end">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-gray-500">日期</span>
              <input type="date" value={date} onChange={e => setDate(e.target.value)}
                className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400" />
            </div>
            <button onClick={lookup} disabled={loading}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-gray-800 text-white rounded-xl text-xs font-bold hover:bg-gray-900 transition disabled:opacity-50">
              {loading ? '查詢中...' : '查詢'}
            </button>
          </div>

          {games.length === 0 && !loading && (
            <p className="text-xs text-gray-400 text-center py-2">查無比賽資料</p>
          )}

          {games.length > 0 && (
            <div className="space-y-2">
              {games.map(g => (
                <div key={g.dbId} className="bg-white border border-gray-100 rounded-xl p-3 space-y-2 shadow-sm">
                  {/* 隊伍名稱 + 狀態 */}
                  <div className="flex items-center gap-2">
                    {statusBadge(g.status)}
                    <span className="text-sm font-bold text-gray-800">{g.teamAway} <span className="text-gray-400 font-normal">@</span> {g.teamHome}</span>
                    <span className="text-xs text-gray-400 ml-auto">{new Date(g.gameDate).toLocaleDateString('zh-TW')}</span>
                  </div>

                  {/* ID 列表 */}
                  <div className="grid grid-cols-3 gap-2">
                    {/* DB game_id */}
                    <div className="bg-gray-50 rounded-lg px-2 py-1.5">
                      <p className="text-[10px] text-gray-400 mb-0.5">DB game_id</p>
                      <div className="flex items-center gap-1">
                        <span className="text-sm font-bold text-gray-800 tabular-nums">{g.dbId}</span>
                        <button onClick={() => copy(g.dbId, `db-${g.dbId}`)}
                          className="ml-auto text-[10px] text-indigo-500 hover:text-indigo-700 font-bold">
                          {copied === `db-${g.dbId}` ? '✓' : '複製'}
                        </button>
                      </div>
                    </div>

                    {/* Docomo game_id */}
                    <div className={`rounded-lg px-2 py-1.5 ${g.docomoGameId ? 'bg-blue-50' : 'bg-gray-50'}`}>
                      <p className="text-[10px] text-gray-400 mb-0.5">Docomo game_id</p>
                      <div className="flex items-center gap-1">
                        <span className={`text-sm font-bold tabular-nums ${g.docomoGameId ? 'text-blue-700' : 'text-gray-300'}`}>
                          {g.docomoGameId ?? '未知'}
                        </span>
                        {g.docomoGameId && (
                          <button onClick={() => copy(g.docomoGameId, `doc-${g.dbId}`)}
                            className="ml-auto text-[10px] text-indigo-500 hover:text-indigo-700 font-bold">
                            {copied === `doc-${g.dbId}` ? '✓' : '複製'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Sanspo globalId */}
                    <div className={`rounded-lg px-2 py-1.5 ${g.sanspoGlobalId ? 'bg-purple-50' : 'bg-gray-50'}`}>
                      <p className="text-[10px] text-gray-400 mb-0.5">Sanspo globalId</p>
                      <div className="flex items-center gap-1">
                        <span className={`text-sm font-bold tabular-nums ${g.sanspoGlobalId ? 'text-purple-700' : 'text-gray-300'}`}>
                          {g.sanspoGlobalId ?? '未知'}
                        </span>
                        {g.sanspoGlobalId && (
                          <button onClick={() => copy(g.sanspoGlobalId, `san-${g.dbId}`)}
                            className="ml-auto text-[10px] text-indigo-500 hover:text-indigo-700 font-bold">
                            {copied === `san-${g.dbId}` ? '✓' : '複製'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── 合併爬蟲手動補完面板 ────────────────────────────────────────────────────
function CombinedManualPanel({ addLog }: { addLog: (msg: string, type: 'success' | 'error' | 'warn') => void }) {
  const [show, setShow] = React.useState(false);
  const [form, setForm] = React.useState({ globalId: '', dbGameId: '' });
  const [mergeDbId, setMergeDbId] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [mergeLoading, setMergeLoading] = React.useState(false);

  return (
    <div className="ml-4 space-y-2">
      <button onClick={() => setShow(v => !v)} className="text-xs text-indigo-600 underline">
        {show ? '收起手動工具' : '手動補完工具'}
      </button>
      {show && (
        <div className="space-y-3 pt-1">
          {/* 單場合併補完 */}
          <div>
            <p className="text-xs font-medium text-gray-600 mb-1">單場合併補完（Sanspo globalId + DB game_id）</p>
            <div className="flex flex-wrap gap-2 items-end">
              <div className="flex flex-col gap-1">
                <span className="text-xs text-gray-400">Sanspo globalId</span>
                <input type="text" placeholder="例：20260855"
                  value={form.globalId}
                  onChange={e => setForm(f => ({ ...f, globalId: e.target.value }))}
                  className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs w-32 focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs text-gray-400">DB game_id</span>
                <input type="number" placeholder="例：456"
                  value={form.dbGameId}
                  onChange={e => setForm(f => ({ ...f, dbGameId: e.target.value }))}
                  className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs w-24 focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </div>
              <button
                disabled={loading || !form.globalId || !form.dbGameId}
                onClick={async () => {
                  const gId = parseInt(form.globalId, 10);
                  const dbId = parseInt(form.dbGameId, 10);
                  if (!gId || !dbId) return;
                  setLoading(true);
                  addLog(`▶ 合併補完 (globalId=${gId}, dbId=${dbId})`, 'warn');
                  try {
                    const res = await scrapeCombinedGame(gId, dbId);
                    addLog(`${res.success ? '✓' : '✗'} ${res.message}`, res.success ? 'success' : 'error');
                  } catch { addLog('✗ 合併補完失敗', 'error'); }
                  finally { setLoading(false); }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition disabled:opacity-50">
                {loading ? '補完中...' : '執行補完'}
              </button>
            </div>
          </div>

          {/* 僅補完姓名 */}
          <div>
            <p className="text-xs font-medium text-gray-600 mb-1">僅補完姓名（已有 Sanspo 逐球資料，補打者/投手名）</p>
            <div className="flex gap-2 items-end">
              <div className="flex flex-col gap-1">
                <span className="text-xs text-gray-400">DB game_id</span>
                <input type="number" placeholder="例：456"
                  value={mergeDbId}
                  onChange={e => setMergeDbId(e.target.value)}
                  className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs w-24 focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </div>
              <button
                disabled={mergeLoading || !mergeDbId}
                onClick={async () => {
                  const dbId = parseInt(mergeDbId, 10);
                  if (!dbId) return;
                  setMergeLoading(true);
                  addLog(`▶ 姓名補完 (dbId=${dbId})`, 'warn');
                  try {
                    const res = await mergeNpbNamesForGame(dbId);
                    addLog(`✓ ${res.message}`, 'success');
                  } catch { addLog('✗ 姓名補完失敗', 'error'); }
                  finally { setMergeLoading(false); }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white rounded-xl text-xs font-bold hover:bg-green-700 transition disabled:opacity-50">
                {mergeLoading ? '補完中...' : '補完姓名'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Sanspo 一球速報手動補完面板 ─────────────────────────────────────────────
function SanspoManualPanel({ addLog }: { addLog: (msg: string, type: 'success' | 'error' | 'warn') => void }) {
  const [show, setShow] = React.useState(false);
  const [form, setForm] = React.useState({ globalId: '', dbGameId: '' });
  const [loading, setLoading] = React.useState(false);

  return (
    <div className="ml-4">
      <button onClick={() => setShow(v => !v)}
        className="text-xs text-indigo-600 underline">
        {show ? '關閉手動補完' : '手動指定 globalId 補完'}
      </button>
      {show && (
        <div className="mt-2 flex flex-wrap gap-2 items-end">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">Sanspo globalId</span>
            <input type="text" placeholder="例：20260855"
              value={form.globalId}
              onChange={e => setForm(f => ({ ...f, globalId: e.target.value }))}
              className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs w-32 focus:outline-none focus:ring-2 focus:ring-indigo-400" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">DB game_id</span>
            <input type="number" placeholder="例：456"
              value={form.dbGameId}
              onChange={e => setForm(f => ({ ...f, dbGameId: e.target.value }))}
              className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs w-24 focus:outline-none focus:ring-2 focus:ring-indigo-400" />
          </div>
          <button
            disabled={loading || !form.globalId || !form.dbGameId}
            onClick={async () => {
              const gId = parseInt(form.globalId, 10);
              const dbId = parseInt(form.dbGameId, 10);
              if (!gId || !dbId) return;
              setLoading(true);
              addLog(`▶ Sanspo 補完 (globalId=${gId}, dbId=${dbId})`, 'warn');
              try {
                const res = await scrapeSanspoGameDirect(gId, dbId);
                addLog(`${res.success ? '✓' : '✗'} ${res.message}`, res.success ? 'success' : 'error');
              } catch { addLog('✗ Sanspo 補完失敗', 'error'); }
              finally { setLoading(false); }
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition disabled:opacity-50">
            {loading ? '補完中...' : '執行補完'}
          </button>
          <p className="w-full text-xs text-gray-400">
            從 Sanspo URL <code className="bg-gray-100 px-1 rounded">global_id=XXXXXXXX</code> 取得 globalId；DB game_id 是 games.id
          </p>
        </div>
      )}
    </div>
  );
}

// ─── 影片管理 Tab（獨立元件避免主元件過長）────────────────────────────────────
function VideoManagerTab({ showMsg }: { showMsg: (m: string) => void }) {
  const [videos, setVideos] = useState<{ id: number; title: string; type: string; url: string; thumbnail_url: string | null; is_active: boolean; category?: string }[]>([]);
  const [ytUrl, setYtUrl] = useState('');
  const [ytTitle, setYtTitle] = useState('');
  const [ytCategory, setYtCategory] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewId, setPreviewId] = useState<number | null>(null);

  const authHeaders = (): Record<string, string> => {
    const token = localStorage.getItem('authToken');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const load = () =>
    fetch(`${API_BASE}/api/v1/videos/admin`, { credentials: 'include', headers: authHeaders() })
      .then(r => r.json()).then(d => Array.isArray(d) && setVideos(d)).catch(() => {});

  React.useEffect(() => { load(); }, []);

  const addYoutube = async () => {
    if (!ytUrl.trim()) return;
    setSaving(true);
    try {
      const r = await fetch(`${API_BASE}/api/v1/videos`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ title: ytTitle, type: 'youtube', url: ytUrl, category: ytCategory }),
      });
      if (!r.ok) throw new Error('新增失敗');
      setYtUrl(''); setYtTitle(''); setYtCategory(''); load();
      showMsg('✅ YouTube 影片已新增');
    } catch { showMsg('❌ 新增失敗'); }
    finally { setSaving(false); }
  };

  const del = async (id: number) => {
    if (!confirm('確定刪除？')) return;
    await fetch(`${API_BASE}/api/v1/videos/${id}`, { method: 'DELETE', credentials: 'include', headers: authHeaders() });
    load(); showMsg('✅ 已刪除');
  };

  const toggle = async (id: number, is_active: boolean) => {
    await fetch(`${API_BASE}/api/v1/videos/${id}`, {
      method: 'PUT', credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ is_active }),
    });
    load();
  };

  return (
    <div className="space-y-6">
      {/* 新增 YouTube */}
      <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <h2 className="text-lg font-black mb-4">▶️ 新增 YouTube 影片</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-black text-gray-500 mb-1">YouTube 網址</label>
            <input
              type="url" placeholder="https://www.youtube.com/watch?v=..."
              value={ytUrl} onChange={e => setYtUrl(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-gray-400"
            />
          </div>
          <div>
            <label className="block text-xs font-black text-gray-500 mb-1">標題（選填）</label>
            <input
              type="text" placeholder="影片標題..."
              value={ytTitle} onChange={e => setYtTitle(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-gray-400"
            />
          </div>
          <div>
            <label className="block text-xs font-black text-gray-500 mb-1">分類（選填，用於前台篩選）</label>
            <input
              type="text" placeholder="例：精華、NPB、CPBL..."
              value={ytCategory} onChange={e => setYtCategory(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-gray-400"
            />
          </div>
          <button
            onClick={addYoutube} disabled={saving || !ytUrl.trim()}
            className="px-6 py-2 bg-red-600 text-white rounded-xl font-black text-sm hover:bg-red-700 transition disabled:opacity-50"
          >
            {saving ? '新增中...' : '➕ 新增'}
          </button>
        </div>
      </div>

      {/* 影片列表 */}
      <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <h2 className="text-lg font-black mb-4">影片列表（{videos.length} 部）</h2>
        {videos.length === 0 ? (
          <p className="text-gray-400 text-sm font-bold text-center py-8">尚無影片</p>
        ) : (
          <div className="space-y-4">
            {videos.map(v => (
              <div key={v.id} className={`rounded-2xl border overflow-hidden transition-all ${v.is_active ? 'border-green-200 bg-green-50/30' : 'border-gray-100 bg-gray-50'}`}>
                {/* 影片資訊列 */}
                <div className="flex items-center gap-3 p-3">
                  {/* 縮圖（點擊預覽） */}
                  <button
                    onClick={() => setPreviewId(previewId === v.id ? null : v.id)}
                    className="relative w-24 h-14 rounded-xl overflow-hidden flex-shrink-0 group"
                    title="點擊預覽影片"
                  >
                    {v.thumbnail_url
                      ? <img src={v.thumbnail_url} alt="" className="w-full h-full object-cover" />
                      : <div className="w-full h-full bg-gray-200 flex items-center justify-center text-gray-400 text-xl">▶</div>
                    }
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                      <span className="text-white text-2xl">{previewId === v.id ? '✕' : '▶'}</span>
                    </div>
                  </button>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-black text-gray-800 truncate">{v.title || '（無標題）'}</p>
                    <p className="text-xs text-gray-400 font-mono truncate mt-0.5">
                      {v.type === 'youtube' ? `youtube.com/watch?v=${v.url}` : v.url}
                    </p>
                    {v.category && (
                      <span className="inline-block text-[9px] font-black px-2 py-0.5 rounded-full bg-blue-100 text-blue-600 mt-1">{v.category}</span>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-2 flex-shrink-0">
                    {/* 首頁顯示切換開關 */}
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <span className="text-xs font-black text-gray-500">首頁顯示</span>
                      <button
                        onClick={() => toggle(v.id, !v.is_active)}
                        className={`relative w-10 h-5 rounded-full transition-colors ${v.is_active ? 'bg-green-500' : 'bg-gray-300'}`}
                      >
                        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${v.is_active ? 'translate-x-5' : 'translate-x-0.5'}`} />
                      </button>
                    </label>
                    {/* 預覽 & 刪除 */}
                    <div className="flex gap-1">
                      <button
                        onClick={() => setPreviewId(previewId === v.id ? null : v.id)}
                        className="text-xs font-bold px-2 py-1 rounded-lg border border-blue-200 text-blue-500 hover:bg-blue-50 transition"
                      >
                        {previewId === v.id ? '收起' : '預覽'}
                      </button>
                      <button onClick={() => del(v.id)}
                        className="text-xs font-bold px-2 py-1 rounded-lg border border-red-200 text-red-400 hover:bg-red-50 transition">
                        刪除
                      </button>
                    </div>
                  </div>
                </div>

                {/* YouTube 內嵌播放器（展開時顯示） */}
                {previewId === v.id && v.type === 'youtube' && (
                  <div className="px-3 pb-3">
                    <div className="relative w-full rounded-xl overflow-hidden bg-black" style={{ paddingTop: '56.25%' }}>
                      <iframe
                        className="absolute inset-0 w-full h-full"
                        src={`https://www.youtube.com/embed/${v.url}?autoplay=1`}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        title={v.title || 'YouTube 影片'}
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
