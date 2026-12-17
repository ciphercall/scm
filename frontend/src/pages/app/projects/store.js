import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { toast } from "react-toastify";
import ProjectService from "@/services/ProjectService";

const projectService = new ProjectService();

// --- Async Thunks using your Service Class ---

export const getProjects = createAsyncThunk(
  "project/getProjects",
  async (_, { rejectWithValue }) => {
    try {
      return await projectService.getAll();
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const pushProject = createAsyncThunk(
  "project/pushProject",
  async (payload, { rejectWithValue }) => {
    try {
      return await projectService.create(payload); // was ProjectService.create(payload)
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const updateProject = createAsyncThunk(
  "project/updateProject",
  async ({ id, payload }, { rejectWithValue }) => {
    try {
      return await projectService.update(id, payload); // was ProjectService.update(id, payload)
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const removeProject = createAsyncThunk(
  "project/removeProject",
  async (id, { rejectWithValue }) => {
    try {
      await projectService.delete(id); // was ProjectService.delete(id)
      return id;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

// --- The Slice ---

export const appProjectSlice = createSlice({
  name: "approject",
  initialState: {
    openProjectModal: false,
    isLoading: false,
    projects: [],
    editItem: {},
    editModal: false,
  },
  reducers: {
    toggleAddModal: (state, action) => {
      state.openProjectModal = action.payload;
    },
    toggleEditModal: (state, action) => {
      state.editModal = action.payload;
    },
    // This allows you to fill the edit form before opening the modal
    setEditItem: (state, action) => {
      state.editItem = action.payload;
    }
  },
  extraReducers: (builder) => {
    builder
      // Fetch Projects
      .addCase(getProjects.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(getProjects.fulfilled, (state, action) => {
        state.isLoading = false;
        // Adjust this if your API returns { data: [...] } or just [...]
        state.projects = action.payload?.data || action.payload || [];
      })
      .addCase(getProjects.rejected, (state) => {
        state.isLoading = false;
      })

      // Create Project
      .addCase(pushProject.fulfilled, (state, action) => {
        state.projects.unshift(action.payload);
        toast.success("Project added successfully");
      })

      // Update Project
      .addCase(updateProject.fulfilled, (state, action) => {
        const updated = action.payload;
        if (!updated?.id) {
          return;
        }
        const index = state.projects.findIndex((item) => item.id === updated.id);
        if (index !== -1) {
          state.projects[index] = updated;
        }
        state.editItem = {};
        state.editModal = false;
        toast.success("Project updated successfully");
      })

      // Delete Project
      .addCase(removeProject.fulfilled, (state, action) => {
        state.projects = state.projects.filter((item) => item.id !== action.payload);
        toast.warning("Project removed successfully");
      });
  },
});

export const { toggleAddModal, toggleEditModal, setEditItem } = appProjectSlice.actions;
export default appProjectSlice.reducer;