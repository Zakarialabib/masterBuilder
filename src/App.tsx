import { useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useSession } from "@/stores";
import { AppShell } from "@/components/shell/AppShell";
import { Dashboard } from "@/routes/Dashboard";
import { Login } from "@/routes/Login";
import { Settings } from "@/routes/Settings";
import { Modules } from "@/routes/Modules";
import { Logs } from "@/routes/Logs";
import { DatabaseStudio } from "@/routes/DatabaseStudio";
import { CrudBuilder } from "@/routes/CrudBuilder";
import { ModelBuilder } from "@/routes/ModelBuilder";
import { Automation } from "@/routes/Automation";
import { BlockEditor } from "@/routes/BlockEditor";
import { Toaster } from "@/components/ui/Toaster";

export default function App() {
  const session = useSession((s) => s.session);
  const authed = Boolean(session);

  return (
    <>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          element={authed ? <AppShell /> : <Navigate to="/login" replace />}
        >
          <Route path="/" element={<Dashboard />} />
          <Route path="/modules" element={<Modules />} />
          <Route path="/database" element={<DatabaseStudio />} />
          <Route path="/crud" element={<CrudBuilder />} />
          <Route path="/models" element={<ModelBuilder />} />
          <Route path="/automation" element={<Automation />} />
          <Route path="/blocks" element={<BlockEditor />} />
          <Route path="/logs" element={<Logs />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
    </>
  );
}
