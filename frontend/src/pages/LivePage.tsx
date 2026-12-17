import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { getGames } from '../api/games';
import { teamLogos } from '../data/staticData';
import type { Game } from '../types';

const LEAGUES = ['ALL', 'CPBL', 'NPB', 'MLB', 'NBA'] as const;

const leagueLabel: Record<string, string> = {
  ALL: '全部',
  CPBL: 'CPBL',
  NPB: 'NPB',
  MLB: 'MLB',
  NBA: 'NBA',
};

export default function LivePage() {
  const navigate = useNavigate();
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('ALL');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchGames = useCallback(async () => {
    setLoading(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const [live, cpbl, npb] = await Promise.all([
        getGames({ status: 'live', date: today }),
        getGames({ league: 'CPBL', date: today }),
        getGames({ league: 'NPB', date: today }),
      ]);
      const merged = new Map<number, Game>();
      [...live, ...cpbl, ...npb].forEach(g => merged.set(g.id, g));
      const all = Array.from(merged.values());
      all.sort((a, b) => {
        const order = { live: 0, scheduled: 1, final: 2 };
        return (order[a.status] ?? 1) - (order[b.status] ?? 1);
      });
      setGames(all);
      setLastUpdated(new Date());
    } catch {
      // keep existing
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGames();
    const interval = setInterval(fetchGames, 30_000);
    return () => clearInterval(interval);
  }, [fetchGames]);

  const filtered = filter === 'ALL'
    ? games
    : games.filter(g => g.league === filter || g.league === `${filter}-W`);

  const liveGames = filtered.filter(g => g.status === 'live');
  const scheduledGames = filtered.filter(g => g.status === 'scheduled');
  const finalGames = filtered.filter(g => g.status === 'final');

  const handleGameClick = (g: Game) => {
    if (g.league === 'NPB' || g.league === 'NPB2') navigate(`/npb/game/${g.id}`);
    else if (g.league === 'CPBL' || g.league === 'CPBL-W') navigate(`/cpbl/game/${g.id}`);
    else if (g.league === 'NBA') navigate(`/nba/game/${g.id}`);
  };

  const GameCard = ({ game }: { game: Game }) => {
    const isLive = game.status === 'live';
    const isFinal = game.status === 'final';
    const isRainout = game.game_detail?.includes('延賽') || game.game_detail?.includes('雨天');

    return (
      <button
        onClick={() => handleGameClick(game)}
        className={`w-full bg-white rounded-2xl p-4 text-left transition-all hover:shadow-md active:scale-[0.98] border ${
          isLive ? 'border-red-200 shadow-sm shadow-red-100' : isRainout ? 'border-blue-200 bg-blue-50' : 'border-gray-100'
        }`}
      >
        <div className="flex justify-between items-center mb-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-gray-400 uppercase tracking-wider">{game.league}</span>
            {game.has_tw_player && <span className="text-xs" title="台灣選手出賽">🇹🇼</span>}
          </div>
          {isRainout ? (
            <span className="text-xs font-bold text-blue-500 bg-blue-50 px-2 py-0.5 rounded-full">🌧 因雨延賽</span>
          ) : isLive ? (
            <span className="flex items-center gap-1.5 text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
              LIVE {game.game_detail}
            </span>
          ) : isFinal ? (
            <span className="text-xs font-bold text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{game.game_detail || '結束'}</span>
          ) : (
            <span className="text-xs font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
              {new Date(game.game_date).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Taipei' })}
            </span>
          )}
        </div>

        <div className="space-y-2">
          {[{ team: game.team_home, score: game.score_home }, { team: game.team_away, score: game.score_away }].map((side, i) => (
            <div key={i} className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img
                  src={teamLogos[side.team]}
                  alt={side.team}
                  className="w-8 h-8 object-contain"
                  onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
                <span className="font-bold text-sm">{side.team}</span>
              </div>
              <span className={`text-xl font-black ${isLive ? 'text-red-600' : 'text-gray-800'}`}>
                {isRainout ? '—' : (side.score ?? '-')}
              </span>
            </div>
          ))}
        </div>

        {game.venue && (
          <p className="text-[10px] text-gray-400 mt-2 truncate">📍 {game.venue}</p>
        )}
      </button>
    );
  };

  const Section = ({ title, icon, games: sectionGames }: { title: string; icon: string; games: Game[] }) => {
    if (sectionGames.length === 0) return null;
    return (
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-base">{icon}</span>
          <h2 className="font-black text-sm text-gray-700">{title}</h2>
          <span className="text-xs text-gray-400 font-bold">({sectionGames.length})</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {sectionGames.map(g => <GameCard key={g.id} game={g} />)}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-black tracking-tight">
            <span className="text-red-600">LIVE</span> 即時比分
          </h1>
          {lastUpdated && (
            <p className="text-[10px] text-gray-400 mt-0.5">
              最後更新 {lastUpdated.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
              ・每 30 秒自動刷新
            </p>
          )}
        </div>
        <button
          onClick={fetchGames}
          disabled={loading}
          className="flex items-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-bold px-3 py-2 rounded-full transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          刷新
        </button>
      </div>

      {/* League Filter */}
      <div className="flex gap-2 mb-5 overflow-x-auto scrollbar-hide">
        {LEAGUES.map(l => (
          <button
            key={l}
            onClick={() => setFilter(l)}
            className={`flex-shrink-0 px-4 py-1.5 rounded-full text-xs font-bold transition ${
              filter === l
                ? 'bg-red-600 text-white'
                : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
            }`}
          >
            {leagueLabel[l]}
          </button>
        ))}
      </div>

      {/* Content */}
      {loading && games.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <RefreshCw className="w-8 h-8 mx-auto mb-3 animate-spin opacity-50" />
          <p className="text-sm font-bold">載入比賽資料中...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <p className="text-4xl mb-3">🏟️</p>
          <p className="text-sm font-bold">目前沒有比賽資料</p>
          <p className="text-xs mt-1">休賽期間或稍後會有比賽</p>
        </div>
      ) : (
        <>
          <Section title="進行中" icon="🔴" games={liveGames} />
          <Section title="即將開始" icon="⏰" games={scheduledGames} />
          <Section title="已結束" icon="🏁" games={finalGames} />
        </>
      )}
    </div>
  );
}
