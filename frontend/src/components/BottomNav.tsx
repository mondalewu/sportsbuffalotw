import { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Home, Trophy, Activity, Search, User, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getGames } from '../api/games';

const sportItems = [
  { label: 'CPBL 中華職棒', path: '/cpbl', emoji: '⚾' },
  { label: 'NPB 日本職棒', path: '/npb', emoji: '⚾' },
  { label: 'MLB 美國職棒', path: '/mlb', emoji: '⚾' },
  { label: '台灣三級棒球', path: '/taiwan-baseball', emoji: '⚾' },
  { label: 'NBA 美國職籃', path: '/nba', emoji: '🏀' },
  { label: 'P.LEAGUE+', path: '/pleague', emoji: '🏀' },
  { label: 'TPBL 超級聯賽', path: '/tpbl', emoji: '🏀' },
  { label: '足球', path: '/soccer', emoji: '⚽' },
  { label: '桌球', path: '/table-tennis', emoji: '🏓' },
  { label: '田徑', path: '/athletics', emoji: '🏃' },
];

export default function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, setAuthModal } = useApp();
  const [sportsOpen, setSportsOpen] = useState(false);
  const [hasLive, setHasLive] = useState(false);

  useEffect(() => {
    const checkLive = () => {
      const today = new Date().toISOString().slice(0, 10);
      getGames({ status: 'live', date: today })
        .then(games => setHasLive(games.some(g => g.status === 'live')))
        .catch(() => {});
    };
    checkLive();
    const interval = setInterval(checkLive, 60_000);
    return () => clearInterval(interval);
  }, []);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sportsOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setSportsOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [sportsOpen]);

  useEffect(() => { setSportsOpen(false); }, [location.pathname]);

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const isSportActive = sportItems.some(s => location.pathname.startsWith(s.path));

  const NavBtn = ({ active, live, onClick, children }: { active: boolean; live?: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button
      onClick={onClick}
      className={`relative flex items-center justify-center w-12 h-12 rounded-full transition-all duration-200 ${
        live
          ? 'bg-red-600 text-white scale-105 shadow-lg shadow-red-600/40'
          : active
            ? 'bg-white text-gray-900 scale-105 shadow-lg'
            : 'text-gray-400 hover:text-white active:scale-95'
      }`}
    >
      {children}
      {live && (
        <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-white animate-pulse" />
      )}
    </button>
  );

  return (
    <>
      {sportsOpen && <div className="md:hidden fixed inset-0 bg-black/40 z-40" onClick={() => setSportsOpen(false)} />}

      <nav className="md:hidden fixed bottom-4 left-4 right-4 z-50" ref={menuRef}>
        {sportsOpen && (
          <div className="bg-gray-900/95 backdrop-blur-lg rounded-2xl mb-2 p-3 shadow-[0_8px_32px_rgba(0,0,0,0.5)] animate-in slide-in-from-bottom-4">
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">選擇運動</span>
              <button onClick={() => setSportsOpen(false)} className="text-gray-500 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {sportItems.map(item => (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-left text-sm font-medium transition-all ${
                    isActive(item.path)
                      ? 'bg-white text-gray-900 font-bold'
                      : 'text-gray-300 hover:bg-white/10 active:bg-white/20'
                  }`}
                >
                  <span className="text-base">{item.emoji}</span>
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="bg-gray-900/95 backdrop-blur-lg rounded-[28px] flex items-center justify-around px-2 py-2 shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
          <NavBtn active={isActive('/')} onClick={() => navigate('/')}>
            <Home className="w-[22px] h-[22px]" strokeWidth={isActive('/') ? 2.5 : 1.8} />
          </NavBtn>

          <NavBtn active={sportsOpen || isSportActive} onClick={() => setSportsOpen(v => !v)}>
            <Trophy className="w-[22px] h-[22px]" strokeWidth={sportsOpen || isSportActive ? 2.5 : 1.8} />
          </NavBtn>

          <NavBtn active={false} live={hasLive} onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
            <Activity className="w-[22px] h-[22px]" strokeWidth={hasLive ? 2.5 : 1.8} />
          </NavBtn>

          <NavBtn active={false} onClick={() => {
            const event = new CustomEvent('open-search');
            window.dispatchEvent(event);
          }}>
            <Search className="w-[22px] h-[22px]" strokeWidth={1.8} />
          </NavBtn>

          <NavBtn active={isActive('/profile')} onClick={() => currentUser ? navigate('/profile') : setAuthModal('login')}>
            <User className="w-[22px] h-[22px]" strokeWidth={isActive('/profile') ? 2.5 : 1.8} />
          </NavBtn>
        </div>
      </nav>
    </>
  );
}
