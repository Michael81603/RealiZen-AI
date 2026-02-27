import React from "react";
import { createBrowserRouter } from "react-router";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { DashboardPage } from "./pages/DashboardPage";
import { HistoryPage } from "./pages/HistoryPage";
import { Root } from "./pages/Root";
import { NotFound } from "./pages/NotFound";
import { ErrorPage } from "./pages/ErrorPage";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: Root,
    // provide a fallback UI if any child route throws during rendering/loader/action
    errorElement: React.createElement(ErrorPage),
    children: [
      { index: true, Component: LoginPage },
      { path: "register", Component: RegisterPage },
      { path: "dashboard", Component: DashboardPage },
      { path: "history", Component: HistoryPage },
      { path: "*", Component: NotFound },
    ],
  },
]);
