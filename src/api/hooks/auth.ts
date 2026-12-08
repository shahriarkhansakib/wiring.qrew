"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SignInRequest, SignUpRequest } from "@/contracts";
import { API_MODE } from "../config";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

/** Fetches fictional demo presets in mock mode only (`GET /api/v1/auth/demo-presets`). */
export function useDemoAuthPresets() {
  return useQuery({
    queryKey: queryKeys.auth.demoPresets(),
    queryFn: ({ signal }) => api.auth.getDemoPresets(signal),
    enabled: API_MODE === "mock",
  });
}

/** Authenticates an account via `POST /api/v1/auth/sign-in`. */
export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SignInRequest) => api.auth.signIn(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
    },
  });
}

/** Registers a new universal account via `POST /api/v1/auth/sign-up`. */
export function useSignUp() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SignUpRequest) => api.auth.signUp(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
    },
  });
}
