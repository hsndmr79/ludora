// Masa izleniyor mu? Izleyici bir koltuktan bakar ama o koltugun sahibi degildir:
// tahtalar bu durumda "Sen" / "Kazandin" yerine oyuncunun adini yazar.
import { createContext, useContext } from 'react';

export const SpectatingContext = createContext(false);
export const useSpectating = () => useContext(SpectatingContext);
