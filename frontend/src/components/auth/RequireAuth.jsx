import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import AuthService from "@/services/AuthService";

export default function RequireAuth({ children }) {
  const location = useLocation();
  const { isAuth, user } = useSelector((state) => state.auth);
  const tokenValid = new AuthService().validateToken();

  if (!isAuth || !user || !tokenValid) {
    if (location.pathname === "/" || location.pathname === "") {
      return null;
    }
    return <Navigate to="/" replace state={{ from: location }} />;
  }

  return children;
}
