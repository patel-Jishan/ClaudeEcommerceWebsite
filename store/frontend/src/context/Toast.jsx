import { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
const Ctx = createContext(() => {});
export const useToast = () => useContext(Ctx);
export function ToastProvider({ children }) {
  const [list, setList] = useState([]);
  const push = useCallback((message, type = 'ok') => {
    const id = Math.random();
    setList((l) => [...l.slice(-2), { id, message, type }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="fixed right-4 bottom-4 z-[100] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2" role="status" aria-live="polite">
        <AnimatePresence>
          {list.map((t) => <motion.div key={t.id} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} className={`rounded-[3px] px-4 py-3 text-sm text-white shadow-xl ${t.type === 'error' ? 'bg-red-700' : 'bg-ink'}`}>{t.message}</motion.div>)}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
