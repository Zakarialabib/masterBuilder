import { AnimatePresence } from "framer-motion";
import { Routes, Route, useLocation, Navigate } from "react-router-dom";
import { useSession } from "@/stores";
import { AppShell } from "@/components/shell/AppShell";
import { Dashboard } from "@/routes/Dashboard";
import { Login } from "@/routes/Login";
import { Settings } from "@/routes/Settings";
import { Modules } from "@/routes/Modules";
import { Catalog } from "@/routes/Catalog";
import { Roles } from "@/routes/Roles";
import { Users } from "@/routes/Users";
import { Blocks } from "@/routes/Blocks";
import { Notes } from "@/routes/Notes";
import { Logs } from "@/routes/Logs";
import { DatabaseStudio } from "@/routes/DatabaseStudio";
import { CrudBuilder } from "@/routes/CrudBuilder";
import { ModelBuilder } from "@/routes/ModelBuilder";
import { Automation } from "@/routes/Automation";
import { BlockEditor } from "@/routes/BlockEditor";
import { Contacts } from "@/routes/Contacts";
import { Invoices } from "@/routes/Invoices";
import { ModulePage } from "@/routes/ModulePage";
import { Config } from "@/routes/Config";
import { Theming } from "@/routes/Theming";
import { Tasks } from "@/routes/Tasks";
import { CrateLab } from "@/routes/CrateLab";
import { Displays } from "@/routes/Displays";
import { Playlists } from "@/routes/Playlists";
import { PageTransition } from "@/components/ui/PageTransition";
import { Toaster } from "@/components/ui/Toaster";

/**
 * Routes wrapped in AnimatePresence so each page animates in/out on navigation.
 * The `key={location.pathname}` forces a fresh mount per route → the
 * PageTransition enter/exit fires. Authed routes sit behind AppShell; the
 * login route is standalone.
 */
export function AnimatedRoutes() {
  const session = useSession((s) => s.session);
  const authed = Boolean(session);
  const location = useLocation();

  return (
    <>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/login" element={<Login />} />
          <Route
            element={authed ? <AppShell /> : <Navigate to="/login" replace />}
          >
            <Route
              path="/"
              element={
                <PageTransition>
                  <Dashboard />
                </PageTransition>
              }
            />
            <Route
              path="/modules"
              element={
                <PageTransition>
                  <Modules />
                </PageTransition>
              }
            />
            <Route
              path="/catalog"
              element={
                <PageTransition>
                  <Catalog />
                </PageTransition>
              }
            />
            <Route
              path="/roles"
              element={
                <PageTransition>
                  <Roles />
                </PageTransition>
              }
            />
            <Route
              path="/users"
              element={
                <PageTransition>
                  <Users />
                </PageTransition>
              }
            />
            <Route
              path="/blocks"
              element={
                <PageTransition>
                  <Blocks />
                </PageTransition>
              }
            />
            <Route
              path="/notes"
              element={
                <PageTransition>
                  <Notes />
                </PageTransition>
              }
            />
            <Route
              path="/contacts"
              element={
                <PageTransition>
                  <Contacts />
                </PageTransition>
              }
            />
            <Route
              path="/tasks"
              element={
                <PageTransition>
                  <Tasks />
                </PageTransition>
              }
            />
            <Route
              path="/displays"
              element={
                <PageTransition>
                  <Displays />
                </PageTransition>
              }
            />
            <Route
              path="/playlists"
              element={
                <PageTransition>
                  <Playlists />
                </PageTransition>
              }
            />
            <Route
              path="/invoices"
              element={
                <PageTransition>
                  <Invoices />
                </PageTransition>
              }
            />
            <Route
              path="/modules/:id"
              element={
                <PageTransition>
                  <ModulePage />
                </PageTransition>
              }
            />
            <Route
              path="/database"
              element={
                <PageTransition>
                  <DatabaseStudio />
                </PageTransition>
              }
            />
            <Route
              path="/crud"
              element={
                <PageTransition>
                  <CrudBuilder />
                </PageTransition>
              }
            />
            <Route
              path="/models"
              element={
                <PageTransition>
                  <ModelBuilder />
                </PageTransition>
              }
            />
            <Route
              path="/cratelab"
              element={
                <PageTransition>
                  <CrateLab />
                </PageTransition>
              }
            />
            <Route
              path="/automation"
              element={
                <PageTransition>
                  <Automation />
                </PageTransition>
              }
            />
            <Route
              path="/blocks"
              element={
                <PageTransition>
                  <BlockEditor />
                </PageTransition>
              }
            />
            <Route
              path="/logs"
              element={
                <PageTransition>
                  <Logs />
                </PageTransition>
              }
            />
            <Route
              path="/contacts"
              element={
                <PageTransition>
                  <Contacts />
                </PageTransition>
              }
            />
            <Route
              path="/tasks"
              element={
                <PageTransition>
                  <Tasks />
                </PageTransition>
              }
            />
            <Route
              path="/displays"
              element={
                <PageTransition>
                  <Displays />
                </PageTransition>
              }
            />
            <Route
              path="/playlists"
              element={
                <PageTransition>
                  <Playlists />
                </PageTransition>
              }
            />
            <Route
              path="/invoices"
              element={
                <PageTransition>
                  <Invoices />
                </PageTransition>
              }
            />
            <Route
              path="/settings"
              element={
                <PageTransition>
                  <Settings />
                </PageTransition>
              }
            />
            <Route
              path="/config"
              element={
                <PageTransition>
                  <Config />
                </PageTransition>
              }
            />
            <Route
              path="/theming"
              element={
                <PageTransition>
                  <Theming />
                </PageTransition>
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
      <Toaster />
    </>
  );
}
