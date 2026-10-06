import { ImageResponse } from 'next/og';

export const size = { width: 64, height: 64 };
export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        width: '64px',
        height: '64px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '16px',
        background: '#ffffff',
        border: '1px solid #dfe3e6',
      }}
    >
      <div
        style={{
          width: '38px',
          height: '38px',
          display: 'flex',
          position: 'relative',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            position: 'absolute',
            width: '22px',
            height: '22px',
            borderRadius: '50%',
            background: '#4f68b8',
            left: '2px',
            top: '3px',
          }}
        />
        <div
          style={{
            position: 'absolute',
            width: '22px',
            height: '22px',
            borderRadius: '50%',
            background: '#c96d3f',
            right: '1px',
            top: '7px',
          }}
        />
        <div
          style={{
            position: 'absolute',
            width: '22px',
            height: '22px',
            borderRadius: '50%',
            background: '#4f8564',
            left: '8px',
            bottom: '1px',
          }}
        />
        <div
          style={{
            position: 'absolute',
            width: '13px',
            height: '13px',
            borderRadius: '50%',
            background: '#ffffff',
            left: '13px',
            top: '13px',
          }}
        />
      </div>
    </div>,
    size,
  );
}
