// AuthService.js

import { jwtDecode } from "jwt-decode";
import ServiceBase from "./ServiceBase";
import dayjs from "dayjs";

class AuthService extends ServiceBase {
  constructor() {
    super();
    this.activityEvents = ["mousemove", "keydown", "click"]; // Track these events for user activity
    this.inactivityLimit = 60 * 60 * 1000; // 60 minutes in milliseconds
    this.setupActivityListeners(); // Set up the activity listeners
    this.syncActivityAcrossTabs(); // Synchronize activity across tabs
  }

  async login(payload) {
    try {
      const url = `${this.baseURL}/api/v2/a/login`;
      const res = await this.axios.post(url, payload);
      return res?.data;
    } catch (err) {
      const validationErrors = err?.response?.data?.errors;

      if (validationErrors && typeof validationErrors === "object") {
        const firstValidationMessage = Object.values(validationErrors)
          .flat()
          .find(Boolean);

        if (firstValidationMessage) {
          throw new Error(firstValidationMessage);
        }
      }

      throw new Error(this.getErrorMessage(err, "Login failed"));
    }
  }

  async register(payload) {
    try {
      const url = `${this.baseURL}/api/v2/register`;
      const res = await this.axios.post(url, payload);
      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getCurrentUser() {
    try {
      const url = `${this.baseURL}/api/v2/get-my-info`;
      const res = await this.axios.get(url);
      return res?.data?.user;
    } catch (err) {
      throw err;
    }
  }

  // Track user activity and reset last activity time
  setupActivityListeners() {
    const resetActivityTime = () => {
      const currentTime = new Date().getTime();
      localStorage.setItem("lastActivityTime", currentTime.toString());
    };

    // Attach event listeners for user activity
    this.activityEvents.forEach((event) => {
      window.addEventListener(event, resetActivityTime);
    });
  }

  // Synchronize activity across tabs
  syncActivityAcrossTabs() {
    window.addEventListener("storage", (event) => {
      if (event.key === "lastActivityTime") {
        // Optional: Log synchronization for debugging
        // console.log("Activity synchronized across tabs:", event.newValue);
      }
    });
  }

  // Validate the token and check for user inactivity
  validateToken() {
    return this.getTokenMonitorState().isValid;
  }

  getTokenMonitorState() {
    try {
      const token = localStorage.getItem("token");
      const loginTime = localStorage.getItem("loginTime");
      const lastActivityTime = parseInt(localStorage.getItem("lastActivityTime") || "0", 10);

      if (!token || !loginTime) {
        return { isValid: false, nextCheckInMs: 0 };
      }

      const currentTime = new Date().getTime();
      const timeSinceLastActivity = currentTime - lastActivityTime;
      const inactivityRemainingMs = this.inactivityLimit - timeSinceLastActivity;

      if (inactivityRemainingMs <= 0) {
        localStorage.removeItem("user");
        localStorage.removeItem("loginTime");
        return { isValid: false, nextCheckInMs: 0 };
      }

      // Decode the token and validate its expiration
      const data = jwtDecode(token);
      const expirationTime = dayjs(data?.exp * 1000); // Get token expiration from JWT
      const expiryRemainingMs = expirationTime.diff(dayjs(), "millisecond");

      // Check if the token is still valid based on its expiration time
      const isTokenStillValid = dayjs().isBefore(expirationTime);
      if (!isTokenStillValid) {
        return { isValid: false, nextCheckInMs: 0 };
      }

      const nextCheckInMs = Math.max(
        5000,
        Math.min(inactivityRemainingMs, expiryRemainingMs, 60 * 1000)
      );

      return {
        isValid: true,
        nextCheckInMs,
      };
    } catch (err) {
      return { isValid: false, nextCheckInMs: 0 };
    }
  }
}

export default AuthService;
