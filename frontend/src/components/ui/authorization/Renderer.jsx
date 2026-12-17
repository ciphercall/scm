import React, { useEffect, useState } from "react";
import AuthorizationService from "@/services/AuthorizationService";
import { useSelector } from "react-redux";
import StatusReadOnly from "../StatusReadOnly";

const Renderer = ({ permissions = [], status = null, children }) => {
  const { user } = useSelector((state) => state.auth);

  // console.log("user", user);

  function canRender() {
    const svc = new AuthorizationService();
    const canShow = svc.canRender(permissions, user?.permissions || []);
    return canShow;
  }

  if (canRender()) {
    return <>{children}</>;
  } else {
    if (status) {
      return <StatusReadOnly status={status} />;
    } else {
      return null;
    }
  }
};

export default Renderer;
