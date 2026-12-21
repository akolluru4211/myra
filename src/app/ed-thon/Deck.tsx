"use client";

export default function Deck() {
  return <label>Presentation (.ppt, .pptx or .pdf, up to 4 MB)
    <input name="deck" type="file" required accept=".ppt,.pptx,.pdf"
      onChange={({currentTarget:input})=>input.setCustomValidity((input.files?.[0]?.size ?? 0)>4194304 ? "Choose slides under 4 MB." : "")}/>
  </label>;
}
