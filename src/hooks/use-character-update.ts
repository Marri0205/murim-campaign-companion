import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";

import { updateCharacter, type Character, type CharacterPatch } from "@/lib/data";

/** Saves a change to a character, showing it at once and rolling back if the save is refused. */
export function useCharacterUpdate(character: Character) {
  const queryClient = useQueryClient();
  const id = character.id;

  return useCallback(
    async (patch: CharacterPatch) => {
      const apply = (c: Character) => (c.id === id ? { ...c, ...patch } : c);
      queryClient.setQueryData<Character>(["character", id], (c) => (c ? apply(c) : c));
      queryClient.setQueriesData<Character[]>({ queryKey: ["campaign-characters"] }, (list) =>
        list?.map(apply),
      );
      try {
        await updateCharacter(id, patch);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not save that change");
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["character", id] }),
          queryClient.invalidateQueries({ queryKey: ["campaign-characters"] }),
        ]);
      }
    },
    [id, queryClient],
  );
}
