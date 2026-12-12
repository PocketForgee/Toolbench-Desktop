// Studio tools: a screen of their own, loaded only when the tool opens.
import { useEffect, useState, type ComponentType } from "react";
import { errorText, type AnyDef } from "./common";

type Screen = ComponentType<{ def: AnyDef }>;

export function Studio({ def }: { def: AnyDef }) {
  const [got, setGot] = useState<{ id: string; Screen?: Screen; err?: string } | null>(null);

  useEffect(() => {
    let live = true;
    def.studio!().then(
      (m) => live && setGot({ id: def.id, Screen: m.default as Screen }),
      (e: unknown) => live && setGot({ id: def.id, err: errorText(e) }),
    );
    return () => {
      live = false;
    };
  }, [def]);

  if (!got || got.id !== def.id) return <main className="main screen" aria-busy="true" />;
  if (!got.Screen)
    return (
      <main className="main screen">
        <p className="err-inline" role="alert">
          {got.err}
        </p>
      </main>
    );
  const S = got.Screen;
  return <S def={def} />;
}
