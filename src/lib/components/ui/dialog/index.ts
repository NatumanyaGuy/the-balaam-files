import Content from './dialog-content.svelte';
import Description from './dialog-description.svelte';
import Header from './dialog-header.svelte';
import Overlay from './dialog-overlay.svelte';
import Portal from './dialog-portal.svelte';
import Title from './dialog-title.svelte';
import Root from './dialog.svelte';

export {
	Root,
	Portal,
	Overlay,
	Content,
	Header,
	Title,
	Description,
	//
	Root as Dialog,
	Portal as DialogPortal,
	Overlay as DialogOverlay,
	Content as DialogContent,
	Header as DialogHeader,
	Title as DialogTitle,
	Description as DialogDescription
};
