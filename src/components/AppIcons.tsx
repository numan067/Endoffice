import React from 'react';
import {
  Archive,
  CheckSquare,
  Download,
  FileArchive,
  FileText,
  Folder,
  FolderOpen,
  UserSquare2,
} from 'lucide-react';
import { FileType } from '../types';

interface TileProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-9 w-9 rounded-lg text-[13px]',
  md: 'h-11 w-11 rounded-xl text-[17px]',
  lg: 'h-12 w-12 rounded-xl text-[19px]',
};

export const DocTileIcon: React.FC<TileProps> = ({ size = 'md', className = '' }) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-[#3b82f6] to-[#1d4ed8] font-display font-bold text-white shadow-sm ${SIZE_CLASSES[size]} ${className}`}
    aria-hidden="true"
  >
    W
  </span>
);

export const SlideTileIcon: React.FC<TileProps> = ({ size = 'md', className = '' }) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-[#f97316] to-[#c2410c] font-display font-bold text-white shadow-sm ${SIZE_CLASSES[size]} ${className}`}
    aria-hidden="true"
  >
    P
  </span>
);

export const SheetTileIcon: React.FC<TileProps> = ({ size = 'md', className = '' }) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-[#22c55e] to-[#15803d] font-display font-bold text-white shadow-sm ${SIZE_CLASSES[size]} ${className}`}
    aria-hidden="true"
  >
    S
  </span>
);

export const PdfTileIcon: React.FC<TileProps> = ({ size = 'md', className = '' }) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-[#f43f5e] to-[#be123c] font-display font-bold text-white shadow-sm ${SIZE_CLASSES[size]} ${className}`}
    aria-hidden="true"
  >
    <span className={size === 'sm' ? 'text-[10px] tracking-tight' : 'text-[12px] tracking-tight'}>
      PDF
    </span>
  </span>
);

export const NoteTileIcon: React.FC<TileProps> = ({ size = 'md', className = '' }) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-[#8b5cf6] to-[#6d28d9] text-white shadow-sm ${SIZE_CLASSES[size]} ${className}`}
    aria-hidden="true"
  >
    <CheckSquare className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
  </span>
);

export const OfficeTileIcon: React.FC<TileProps> = ({ size = 'md', className = '' }) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-[#64748b] to-[#334155] text-white shadow-sm ${SIZE_CLASSES[size]} ${className}`}
    aria-hidden="true"
  >
    <FileArchive className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
  </span>
);

export const FolderAllTileIcon: React.FC<TileProps> = ({ size = 'md', className = '' }) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-[#38bdf8] to-[#0284c7] text-white shadow-sm ${SIZE_CLASSES[size]} ${className}`}
    aria-hidden="true"
  >
    <FolderOpen className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
  </span>
);

export const MyDocsTileIcon: React.FC<TileProps> = ({ size = 'md', className = '' }) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-[#60a5fa] to-[#2563eb] text-white shadow-sm ${SIZE_CLASSES[size]} ${className}`}
    aria-hidden="true"
  >
    <UserSquare2 className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
  </span>
);

export const ImportTileIcon: React.FC<TileProps> = ({ size = 'md', className = '' }) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-[#0ea5e9] to-[#0369a1] text-white shadow-sm ${SIZE_CLASSES[size]} ${className}`}
    aria-hidden="true"
  >
    <Download className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
  </span>
);

export const FormatsTileIcon: React.FC<TileProps> = ({ size = 'md', className = '' }) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-[#14b8a6] to-[#0f766e] text-white shadow-sm ${SIZE_CLASSES[size]} ${className}`}
    aria-hidden="true"
  >
    <Folder className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
  </span>
);

export const BackupTileIcon: React.FC<TileProps> = ({ size = 'md', className = '' }) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-[#6366f1] to-[#4338ca] text-white shadow-sm ${SIZE_CLASSES[size]} ${className}`}
    aria-hidden="true"
  >
    <Archive className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
  </span>
);

export const FileTypeTile: React.FC<{ type: FileType; size?: 'sm' | 'md' | 'lg' }> = ({
  type,
  size = 'sm',
}) => {
  switch (type) {
    case 'doc':
      return <DocTileIcon size={size} />;
    case 'sheet':
      return <SheetTileIcon size={size} />;
    case 'slide':
      return <SlideTileIcon size={size} />;
    case 'pdf':
      return <PdfTileIcon size={size} />;
    case 'note':
      return <NoteTileIcon size={size} />;
    case 'office':
      return <OfficeTileIcon size={size} />;
    default:
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center bg-slate-500 text-white ${SIZE_CLASSES[size]}`}
        >
          <FileText className="h-4 w-4" />
        </span>
      );
  }
};
