package com.abhishekhegdekar.bombayremains;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class AssetServerTest {
    @Test
    public void readsWhichPartIsAskedFor() {
        assertArrayEquals(new long[] {0, 999, 1000}, AssetServer.part("bytes=0-", 1000));
        assertArrayEquals(new long[] {100, 199, 1000}, AssetServer.part("bytes=100-199", 1000));
        assertArrayEquals(new long[] {900, 999, 1000}, AssetServer.part("bytes=900-5000", 1000));
        assertArrayEquals(new long[] {990, 999, 1000}, AssetServer.part("bytes=-10", 1000));
    }

    @Test
    public void leavesWhatMakesNoSense() {
        assertNull(AssetServer.part("bytes=1000-", 1000));
        assertNull(AssetServer.part("bytes=5-2", 1000));
        assertNull(AssetServer.part("bytes=0-1,5-6", 1000));
        assertNull(AssetServer.part("bytes=x-", 1000));
        assertNull(AssetServer.part("items=0-1", 1000));
        assertNull(AssetServer.part("bytes=0-", 0));
    }
}
