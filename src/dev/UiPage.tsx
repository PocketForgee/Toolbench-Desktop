// /dev/ui: every kit component in its states, for design review (PHASE-02 step 4).
import { useState } from "react";
import { fmtBytes } from "../core/format";
import { SubBar } from "../shell/frame";
import { confirmBox, toast } from "../ui/feedback";
import {
  BottomSheet,
  Button,
  Card,
  ChainLine,
  Chip,
  Chips,
  DropArea,
  Empty,
  List,
  ListRow,
  Progress,
  ResultBars,
  Section,
  Segmented,
  Slider,
  Tile,
} from "../ui/kit";

export function UiPage() {
  const [seg, setSeg] = useState("jpg");
  const [chip, setChip] = useState(1920);
  const [q, setQ] = useState(75);
  const [sheet, setSheet] = useState(false);
  return (
    <>
      <SubBar title="UI kit" />
      <main className="main screen">
        <Section title="Buttons">
          <div className="dev-grid">
            <Button variant="primary">Primary</Button>
            <Button>Secondary</Button>
            <Button variant="danger">Delete</Button>
            <Button disabled>Disabled</Button>
            <Button icon="save">With icon</Button>
          </div>
        </Section>
        <Section title="Choices">
          <Segmented<string>
            label="Format"
            value={seg}
            choices={[
              ["jpg", "JPG"],
              ["webp", "WebP"],
              ["png", "PNG"],
            ]}
            onChange={setSeg}
          />
          <div style={{ height: 16 }} />
          <Chips<number>
            value={chip}
            choices={[
              [0, "Original"],
              [1920, "1920"],
              [1280, "1280"],
            ]}
            onChange={setChip}
          />
          <div style={{ height: 16 }} />
          <div className="chips">
            <Chip onClick={() => toast("Chip pressed")}>merge pdf</Chip>
            <Chip onClick={() => toast("Chip pressed")}>resize</Chip>
          </div>
        </Section>
        <Section title="Slider">
          <Card className="opt">
            <Slider
              label="Quality"
              value={q}
              min={30}
              max={95}
              ends={["Smaller file", "Sharper photo"]}
              onChange={setQ}
            />
          </Card>
        </Section>
        <Section title="Rows and tiles">
          <Card>
            <List>
              <li>
                <ListRow icon="image" title="Image Compressor" sub="Images" chev onClick={() => {}} />
              </li>
              <li>
                <ListRow icon="clock" title="Static row" sub="No action" />
              </li>
            </List>
          </Card>
          <ul className="tiles" style={{ marginTop: 16 }}>
            <li>
              <Tile icon="pdf" label="Merge PDF" onClick={() => {}} />
            </li>
            <li>
              <Tile icon="calc" label="EMI Calculator" onClick={() => {}} />
            </li>
          </ul>
        </Section>
        <Section title="Progress and results">
          <Progress value={0.4} label="Compressing" />
          <Card className="result mt-4">
            <ResultBars before={4_800_000} after={1_100_000} format={fmtBytes} />
          </Card>
          <ChainLine from="Image Compressor" what="6 photos" />
        </Section>
        <Section title="Drop area">
          <DropArea title="Pick photos" text="JPG, PNG or WebP." note="compressed on this phone">
            <Button variant="primary" icon="plus">
              Choose photos
            </Button>
          </DropArea>
        </Section>
        <Section title="Empty and error">
          <Card>
            <Empty title="Nothing opened yet">Tools you open show up here</Empty>
          </Card>
          <div className="errcard mt-4" role="alert">
            <b>Stopped. </b>This photo is damaged or not a photo.
          </div>
        </Section>
        <Section title="Overlays">
          <div className="dev-grid">
            <Button onClick={() => setSheet(true)}>Sheet</Button>
            <Button
              onClick={async () =>
                toast((await confirmBox("Clear 6 photos?", "They haven't been saved.", "Clear")) ? "Cleared" : "Kept")
              }
            >
              Confirm
            </Button>
            <Button onClick={() => toast("Saved 6 photos", "In your Downloads folder")}>Toast</Button>
          </div>
        </Section>
      </main>
      <BottomSheet open={sheet} onClose={() => setSheet(false)} title="Open with">
        <p className="sub">A bottom sheet on a native dialog.</p>
        <div style={{ padding: "8px 20px 0", display: "flex" }}>
          <Button grow onClick={() => setSheet(false)}>
            Close
          </Button>
        </div>
      </BottomSheet>
    </>
  );
}
