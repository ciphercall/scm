import { createTheme } from 'react-data-table-component';

function initTheme() {
  return createTheme(
    'solarized',
    {
      text: {
        primary: '#fff',
        secondary: '#fff'
      },
      background: {
        default: '#0f172a'
      },
      context: {
        background: '#cb4b16',
        text: '#FFFFFF'
      },
      divider: {
        default: '#1e293b'
      },
      button: {
        default: '#2aa198',
        hover: 'rgba(0,0,0,.08)',
        focus: 'rgba(255,255,255,.12)',
        disabled: 'rgba(255, 255, 255, .34)'
      },
      sortFocus: {
        default: '#2aa198'
      }
    },
    'dark'
  );
}

export default initTheme;
