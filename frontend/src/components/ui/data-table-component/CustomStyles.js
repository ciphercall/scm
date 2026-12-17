// Static dark-mode styles kept for non-SCM pages (backward compat)
const customStyles = {
  table: {
    style: {
      width: 'max-content',
      minWidth: '100%',
      maxWidth: 'none',
    },
  },
  headCells: {
    style: {
      backgroundColor: '#e2e8f0',
      borderBottom: '1px solid #cbd5e1',
      borderRight: '1px solid #cbd5e1',
      textAlign: 'center',
      color: '#0f172a',
      fontWeight: '600',
      fontSize: '12px',
      wordWrap: 'break-word',
      whiteSpace: 'normal',
      padding: '2px 0',
    }
  },
  rows: {
    style: {
      fontSize: '12px',
      wordWrap: 'break-word',
      whiteSpace: 'normal',
      backgroundColor: '#ffffff',
    },
  },
  cells: {
    style: {
      borderBottom: '1px solid #e2e8f0',
      borderRight: '1px solid #e2e8f0',
      borderLeft: '0.5px solid #e2e8f0',
      textAlign: 'center',
      wordWrap: 'break-word',
      whiteSpace: 'normal',
      fontSize: '12px',
      color: '#334155',
      padding: '2px 0',
    }
  }
};

// Dynamic styles that respond to dark mode — used by ScmDataTable
export const getCustomStyles = (isDark) => ({
  table: {
    style: {
      // Grow with the columns so row backgrounds (stripes) span the full
      // scrollable width. RDT's base TableStyle caps the box at
      // max-width: 100%, which would clip the stripe at the container
      // edge while transparent cells overflow past it.
      width: 'max-content',
      minWidth: '100%',
      maxWidth: 'none',
      backgroundColor: isDark ? '#0f172a' : '#ffffff',
    },
  },
  tableWrapper: {
    style: {
      display: 'block',
      width: '100%',
      minWidth: '100%',
    },
  },
  responsiveWrapper: {
    style: {
      // Neutralize RDT fixedHeader max-height so pagination is not trapped
      // inside an 80vh box that tall rows overflow and paint over.
      // ScmDataTable owns horizontal scroll on its outer host.
      maxHeight: 'none',
      overflowX: 'visible',
      overflowY: 'visible',
      backgroundColor: isDark ? '#0f172a' : '#ffffff',
    },
  },
  headCells: {
    style: {
      backgroundColor: isDark ? '#1e293b' : '#f8fafc',
      borderBottom: `2px solid ${isDark ? '#475569' : '#cbd5e1'}`,
      borderRight: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
      textAlign: 'center',
      color: isDark ? '#e2e8f0' : '#1e293b',
      fontWeight: '700',
      fontSize: '10px',
      letterSpacing: '0',
      textTransform: 'uppercase',
      wordWrap: 'break-word',
      whiteSpace: 'normal',
      padding: '6px 4px',
      overflow: 'hidden',
    }
  },
  rows: {
    style: {
      fontSize: '11px',
      minHeight: '36px',
      wordWrap: 'break-word',
      whiteSpace: 'normal',
      backgroundColor: isDark ? '#1e293b' : '#f8fafc',
      transition: 'background-color 0.15s ease',
      '&:hover': {
        backgroundColor: isDark ? '#1e293b' : '#f0fdf4',
      },
    },
    stripedStyle: {
      // Must differ from rows.style.backgroundColor or the zebra pattern is invisible.
      backgroundColor: isDark ? '#0f172a' : '#f1f5f9',
    },
  },

  expanderRow: {
    style: {
      padding: 0,
      margin: 0,
      backgroundColor: isDark ? '#020617' : '#ffffff',
    },
  },

  cells: {
    style: {
      borderBottom: `1px solid ${isDark ? '#1e293b' : '#f1f5f9'}`,
      borderRight: `1px solid ${isDark ? '#1e293b' : '#f1f5f9'}`,
      textAlign: 'center',
      wordWrap: 'break-word',
      whiteSpace: 'normal',
      fontSize: '11px',
      color: isDark ? '#cbd5e1' : '#334155',
      padding: '4px 4px',
      overflow: 'hidden',
    }
  },
  pagination: {
    style: {
      borderTop: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
      backgroundColor: isDark ? '#0f172a' : '#ffffff',
      color: isDark ? '#94a3b8' : '#475569',
      fontSize: '12px',
      minHeight: '48px',
    },
    pageButtonsStyle: {
      borderRadius: '8px',
      height: '32px',
      width: '32px',
      padding: '4px',
      margin: '0 2px',
      cursor: 'pointer',
      transition: 'all 0.2s ease',
      fill: isDark ? '#94a3b8' : '#475569',
      '&:hover:not(:disabled)': {
        backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
      },
      '&:disabled': {
        cursor: 'not-allowed',
        fill: isDark ? '#334155' : '#cbd5e1',
      },
    },
  },
});

export default customStyles;
