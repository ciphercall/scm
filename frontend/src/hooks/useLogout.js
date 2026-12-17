import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { logOut } from "@/store/api/auth/authSlice";
import AuthService from "@/services/AuthService";
import { clearAllPlannerDraftSessions } from "@/pages/purchase-requisition/purchaseRequisitionPlannerUtils";
import { clearResponseCache } from "@/prefetch/responseCache";
import { clearSharedWarmerMemo } from "@/prefetch/scmRouteManifest";

const SESSION_KEYS = ["user", "token", "loginTime", "lastActivityTime"];

const useLogout = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const logoutHandler = () => {
    clearAllPlannerDraftSessions();
    clearResponseCache();
    clearSharedWarmerMemo();
    SESSION_KEYS.forEach((key) => localStorage.removeItem(key));

    const authService = new AuthService();
    delete authService.axios.defaults.headers.common.Authorization;

    dispatch(logOut());
    navigate("/", { replace: true });
  };

  return logoutHandler;
};

export default useLogout;
