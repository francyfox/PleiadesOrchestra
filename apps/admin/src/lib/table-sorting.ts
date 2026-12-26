import {
	createSortedRowModel,
	rowSortingFeature,
	sortFns,
} from "@tanstack/svelte-table";

/** For a table whose whole list is in the browser: a header click sorts it. */
export const sortedFeatures = {
	rowSortingFeature,
	sortedRowModel: createSortedRowModel(),
	sortFns,
};

/** What a sortable header asks of its column. */
export interface SortableHeader {
	column: {
		getCanSort?: () => boolean;
		getIsSorted: () => false | "asc" | "desc";
		getToggleSortingHandler: () => ((event: unknown) => void) | undefined;
	};
}
