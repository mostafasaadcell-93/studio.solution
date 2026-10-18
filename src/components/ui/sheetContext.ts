import { createContext, useContext } from 'react';

/** True inside a <Sheet>: text fields switch to the bottom-sheet input so the sheet rises above the keyboard. */
export const InSheetContext = createContext(false);
export const useInSheet = () => useContext(InSheetContext);
