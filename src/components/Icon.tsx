const paths = {
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  down: "M6 9l6 6 6-6",
  close: "M6 6l12 12M18 6L6 18",
  art: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4",
  text: "M4 6h16M4 11h16M4 16h10",
  chat: "M4 5h16v11H11l-4 4v-4H4z",
  heart: "M12 20S4 15 4 9.5a4 4 0 0 1 8-1 4 4 0 0 1 8 1C20 15 12 20 12 20z",
  play: "M7 4l13 8-13 8z",
  pause: "M9 5v14M15 5v14",
  check: "M5 12l5 5 9-10",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M16 16l5 5",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  pen: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3",
  box: "M4 5h16v4H4zM5 9v10h14V9M10 13h4",
  more: "M12 6h0M12 12h0M12 18h0",
  bookmark: "M6 4h12v17l-6-4-6 4z",
  share: "M14 5l7 6-7 6v-4c-6 0-9 2-11 5 1-6 5-9 11-9z",
  send: "M5 12h14M13 6l6 6-6 6",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M5 20c0-4 3-6 7-6s7 2 7 6",
};

export default function Icon({
  name,
  size = 24,
  stroke = 1.8,
  fill = "none",
}: {
  name: keyof typeof paths;
  size?: number;
  stroke?: number;
  fill?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      <path d={paths[name]} />
    </svg>
  );
}
