export default function Logo({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* First hexagon */}
      <path
        d="M14 2L23.5 7.5V18.5L14 24L4.5 18.5V7.5L14 2Z"
        stroke="#0f0f0f"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Second hexagon, offset */}
      <path
        d="M14 5L21.5 9.5V17.5L14 22L6.5 17.5V9.5L14 5Z"
        stroke="#0f0f0f"
        strokeWidth="1.5"
        strokeLinejoin="round"
        opacity="0.4"
      />
    </svg>
  );
}
