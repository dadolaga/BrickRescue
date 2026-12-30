const paths = {
  back: 'M15 5l-7 7 7 7',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3',
  next: 'M9 5l7 7-7 7',
  plus: 'M12 4v16M4 12h16',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M4 12.5l5 5L20 6.5',
  warning: 'M12 4l9 16H3zM12 10v4M12 17v.5',
  sound: 'M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 010 6M19.5 6.5a8 8 0 010 11',
  mute: 'M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5',
  camera: 'M3 8h4.5L9 5h6l1.5 3H21v11H3zM12 16.5a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4',
  noCamera: 'M3 8h4.5L9 5h6l1.5 3H21v11H3zM3 3l18 18',
  brick: 'M3 9h18v11H3zM6 9V5h4v4M14 9V5h4v4',
};

export function Icon({ name, size = 24 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg className="icon" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
