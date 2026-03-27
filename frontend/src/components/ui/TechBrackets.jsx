export default function TechBrackets({ size = 6, color = '#e5e7eb', offset = 2 }) {
  const style = {
    position: 'absolute',
    width: `${size}px`,
    height: `${size}px`,
  };
  const borderColor = color;

  return (
    <>
      {/* Top-left */}
      <div style={{ ...style, top: offset, left: offset, borderTop: `1px solid ${borderColor}`, borderLeft: `1px solid ${borderColor}` }} />
      {/* Top-right */}
      <div style={{ ...style, top: offset, right: offset, borderTop: `1px solid ${borderColor}`, borderRight: `1px solid ${borderColor}` }} />
      {/* Bottom-left */}
      <div style={{ ...style, bottom: offset, left: offset, borderBottom: `1px solid ${borderColor}`, borderLeft: `1px solid ${borderColor}` }} />
      {/* Bottom-right */}
      <div style={{ ...style, bottom: offset, right: offset, borderBottom: `1px solid ${borderColor}`, borderRight: `1px solid ${borderColor}` }} />
    </>
  );
}
