// Save SVG / Save PNG buttons for a diagram drawn as an SVG string.
import { errorText, saveBytes, saveText, svgToPng } from "../../templates/common";
import { toast } from "../../ui/feedback";
import { Button } from "../../ui/kit";

export function SaveImage({ svg, name, disabled }: { svg: () => string; name: string; disabled?: boolean }) {
  const png = async () => {
    try {
      await saveBytes(`${name}.png`, await svgToPng(svg(), 2), "image/png");
    } catch (e) {
      toast("Couldn't save", errorText(e));
    }
  };
  return (
    <>
      <Button icon="save" disabled={disabled} onClick={() => void saveText(`${name}.svg`, svg(), "image/svg+xml")}>
        SVG
      </Button>
      <Button variant="primary" grow icon="save" disabled={disabled} onClick={() => void png()}>
        Save PNG
      </Button>
    </>
  );
}
