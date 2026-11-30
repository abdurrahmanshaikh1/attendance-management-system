import * as api from "@/api";
import { useMutation } from "@tanstack/react-query";

export const useRegisterApi = () => useMutation({ mutationFn: api.register });
export const useLogin = () => useMutation({ mutationFn: api.login });
export const useVerify = () => useMutation({ mutationFn: api.verifyUser });
export const useLogoutApi = () => useMutation({ mutationFn: api.logout });
