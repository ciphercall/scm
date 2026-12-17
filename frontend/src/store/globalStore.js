import { create } from "zustand";

export const useGlobalStore = create((set) => ({
  globals: {},
  clickedJobId: "", // store only 1 ID
  bookId: "",
   activeTab: "overview-dashboard", // sensible default, pick your first tab
  setActiveTab: (tab) => set({ activeTab: tab }),
  
  setGlobal: (key, value) =>
    set((state) => ({
      globals: { ...state.globals, [key]: value },
    })),

  addClickedJobId: (jobId) => set({ clickedJobId: jobId }), // ✅ just replace with new ID

  addBookId: (bookId) => set({ bookId: bookId }),

  clearClickedJobIds: () => set({ clickedJobId: "" }),
}));
