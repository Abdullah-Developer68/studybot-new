"use client";

import { useEffect } from "react";
import type { User } from "@/types/user";
import { useModelsActions } from "@/zustand/stores/models-store";
import { useThreadsActions } from "@/zustand/stores/threads-store";
import { useUserActions } from "@/zustand/stores/user-store";

// Copies the signed-in user from the server into the store,
// then loads the models and chats that belong to them
export function SessionSync({ name, email, plan }: User) {
  const { sessionLoaded } = useUserActions();
  const { modelsRequested } = useModelsActions();
  const { threadsRequested } = useThreadsActions();

  useEffect(() => {
    sessionLoaded({ name, email, plan });
  }, [sessionLoaded, name, email, plan]);

  useEffect(() => {
    void modelsRequested();
    void threadsRequested();
  }, [modelsRequested, threadsRequested]);

  return null;
}
