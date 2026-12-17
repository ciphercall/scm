import React from "react";
import { Navigate } from "react-router-dom";
import { useSelector } from "react-redux";
import AuthService from "@/services/AuthService";

export default function RequireGuest({ children }) {
  const { isAuth, user } = useSelector((state) => state.auth);
  const tokenValid = new AuthService().validateToken();

  if (isAuth && user && tokenValid) {
    return <Navigate to="/dashboard-hub" replace />;
  }

  return children;
}
